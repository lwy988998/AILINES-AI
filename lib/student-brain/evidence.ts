/**
 * Student Brain 第三阶段 —— 自动学习回流 v0.1。
 *
 * 唯一入口 processLearningEvidence()。所有「真实学习行为」都必须经过这里，
 * route 不允许直接调用 updateKnowledgeMastery() / recordMistake()。
 *
 * 处理流程（单个事务内完成）：
 *   校验入参 → 幂等检查（StudentBrainEvidence 唯一键）
 *   → 知识点 find-or-create → 更新 KnowledgeMastery
 *   → 若 incorrect 再写 MistakeRecord → 记录已处理的证据
 *
 * 设计边界（重要）：
 * - 只接受「明确对/错」的强证据（选择题判分、明确的评测结果）。
 * - 不因为浏览页面、点击完成、普通聊天而更新掌握度。
 * - 本轮不自动写 StudentMemory（一次答错 ≠ 长期弱项，留给下一阶段）。
 * - sourceId 由服务端推导，客户端无法指定，因此无法靠伪造 id 反复加分。
 */

import { createHash } from 'node:crypto';
import { prisma } from '@/lib/db/prisma';
import { createLogger, toLogError } from '@/lib/log';
import type { StudentBrainDbClient } from '@/lib/student-brain/db';
import { StudentBrainStorageError, StudentBrainValidationError } from '@/lib/student-brain/errors';
import { normalizeMistakeText, normalizeOptionalTextWithLimit, requireUserId } from '@/lib/student-brain/identity';
import { resolveKnowledgePoint } from '@/lib/student-brain/knowledge';
import { MAX_ID_LENGTH, MAX_KNOWLEDGE_POINT_NAME_LENGTH } from '@/lib/student-brain/limits';
import { updateKnowledgeMastery } from '@/lib/student-brain/mastery';
import { recordMistake } from '@/lib/student-brain/mistakes';
import { isMasteryResult } from '@/lib/student-brain/types';
import type { MasteryResult } from '@/lib/student-brain/types';

const logger = createLogger('student-brain');

/** 允许的证据来源。新增来源必须同时补测试，避免模糊信号混入。 */
export const LEARNING_EVIDENCE_SOURCES = ['quiz', 'exercise', 'learning_card', 'assessment'] as const;
export type LearningEvidenceSource = (typeof LEARNING_EVIDENCE_SOURCES)[number];

export function isLearningEvidenceSource(value: unknown): value is LearningEvidenceSource {
  return typeof value === 'string' && (LEARNING_EVIDENCE_SOURCES as readonly string[]).includes(value);
}

export type LearningEvidence = {
  /** 只能来自服务端 session。 */
  userId: string;
  source: LearningEvidenceSource;
  /** 业务侧唯一事件 id（服务端推导）。 */
  sourceId: string;
  /** 明确的学习结果。 */
  result: MasteryResult;
  /** 学科（会做归一化，避免 Python / python 分裂成两个知识点）。 */
  subject: string;
  /** 知识点名称，优先取课程结构里的 topicTitle。 */
  knowledgePointName: string;
  courseId?: string | null;
  /** 本次判定的可信度 0-1，缺省走 mastery 的默认值。 */
  confidence?: number | string | null;
  question?: string | null;
  userAnswer?: string | null;
  correctAnswer?: string | null;
  analysis?: string | null;
  mistakeType?: string | null;
  occurredAt?: Date;
};

export type LearningEvidenceOutcome = {
  /** true = 本次真的计入了 Student Brain；false = 幂等命中，未重复计入。 */
  processed: boolean;
  duplicate: boolean;
  knowledgePointName: string;
  subject: string;
  result: MasteryResult;
  /** 掌握度变化量（幂等命中时为 0）。 */
  delta: number;
  masteryScore: number | null;
  /** 本次是否新建了错题记录。 */
  mistakeRecorded: boolean;
};

/**
 * 学科归一化（小型、确定性，不做 ontology）：
 * 折叠空白 → 去掉常见前后缀填充词 → 去掉中英文之间的空格 → 拉丁统一小写
 * → 命中已知别名时用规范展示名 → 首字母大写 → 截断。
 */
const SUBJECT_ALIASES: Record<string, string> = {
  python: 'Python',
  javascript: 'JavaScript',
  js: 'JavaScript',
  typescript: 'TypeScript',
  ts: 'TypeScript',
  react: 'React',
  vue: 'Vue',
  node: 'Node.js',
  sql: 'SQL',
  excel: 'Excel',
  ppt: 'PPT',
  powerpoint: 'PowerPoint',
  ai: 'AI',
  nextjs: 'Next.js',
  'next.js': 'Next.js',
  java: 'Java',
  'c++': 'C++',
  html: 'HTML',
  css: 'CSS',
};

const SUBJECT_FILLER_PREFIX = /^(学习|学|掌握|精通|入门|零基础|从零开始|了解|认识)+/;
const SUBJECT_FILLER_SUFFIX = /(学习|入门|基础|教程|课程|从零开始|零基础|开发|编程|工程师|实战|进阶|提升)+$/;
const CJK = '\\u4e00-\\u9fff';

export function normalizeSubject(raw: string): string {
  let value = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!value) return '通用';

  value = value.replace(SUBJECT_FILLER_PREFIX, '').replace(SUBJECT_FILLER_SUFFIX, '').trim();
  if (!value) return '通用';

  // 去掉中英文之间的空格：`Python 编程` 与 `Python编程` 归一为同一个学科
  value = value.replace(new RegExp(`\\s+(?=[${CJK}])`, 'g'), '').replace(new RegExp(`(?<=[${CJK}])\\s+`, 'g'), '');

  const lowered = value.toLowerCase();
  const alias = SUBJECT_ALIASES[lowered] ?? SUBJECT_ALIASES[lowered.replace(/\s+/g, '')];
  if (alias) return alias;

  value = lowered.replace(/[a-z]/, (match) => match.toUpperCase());
  return value.slice(0, 40);
}

/** 知识点名称归一化。 */
export function normalizeKnowledgePointNameForEvidence(raw: string): string {
  return String(raw || '').replace(/\s+/g, ' ').trim().slice(0, MAX_KNOWLEDGE_POINT_NAME_LENGTH);
}

/**
 * 推导一份学习证据的 sourceId。
 * 同一份学习内容（同一 session + 同一题目 + 同一题干）永远得到同一个 id，
 * 因此双击 / 重试 / 刷新 / 并发都只会被计入一次。
 * 题干指纹保证「换一版讲解后重新作答」会被当作新证据。
 */
export function buildEvidenceSourceId(input: { scope: string; slot: string; fingerprintSource: string }): string {
  const fingerprint = createHash('sha1').update(input.fingerprintSource).digest('hex').slice(0, 10);
  return `${input.scope}#${input.slot}#${fingerprint}`.slice(0, 160);
}

function validateEvidence(evidence: LearningEvidence) {
  if (!isLearningEvidenceSource(evidence.source)) {
    throw new StudentBrainValidationError('学习证据来源不合法。');
  }
  if (!isMasteryResult(evidence.result)) {
    throw new StudentBrainValidationError('学习结果只能是 correct 或 incorrect。');
  }
  if (!evidence.sourceId || evidence.sourceId.length > 160) {
    throw new StudentBrainValidationError('学习证据缺少有效的 sourceId。');
  }
  const knowledgePointName = normalizeKnowledgePointNameForEvidence(evidence.knowledgePointName);
  if (!knowledgePointName) {
    throw new StudentBrainValidationError('学习证据缺少知识点。');
  }
  // 答错的证据必须带题干：错题记录不允许凭空捏造内容。
  if (evidence.result === 'incorrect' && !normalizeMistakeText(evidence.question)) {
    throw new StudentBrainValidationError('答错的学习证据必须带题干。');
  }
  return { knowledgePointName, subject: normalizeSubject(evidence.subject) };
}

/** 单个事务内完成的回流主体。 */
async function applyEvidence(
  client: StudentBrainDbClient,
  evidence: LearningEvidence,
  normalized: { knowledgePointName: string; subject: string },
): Promise<LearningEvidenceOutcome> {
  const userId = requireUserId(evidence.userId);
  const existing = await client.studentBrainEvidence.findUnique({
    where: { userId_source_sourceId: { userId, source: evidence.source, sourceId: evidence.sourceId } },
    select: { id: true },
  });

  if (existing) {
    return {
      processed: false,
      duplicate: true,
      knowledgePointName: normalized.knowledgePointName,
      subject: normalized.subject,
      result: evidence.result,
      delta: 0,
      masteryScore: null,
      mistakeRecorded: false,
    };
  }

  const knowledgePoint = await resolveKnowledgePoint(
    { subject: normalized.subject, name: normalized.knowledgePointName },
    client,
  );

  const mastery = await updateKnowledgeMastery(
    {
      userId,
      knowledgePoint: { subject: normalized.subject, name: normalized.knowledgePointName },
      result: evidence.result,
      confidence: evidence.confidence,
      studiedAt: evidence.occurredAt,
    },
    client,
  );

  let mistakeRecorded = false;
  if (evidence.result === 'incorrect') {
    const question = normalizeMistakeText(evidence.question);
    if (!question) throw new StudentBrainValidationError('答错的学习证据必须带题干。');

    await recordMistake(
      {
        userId,
        courseId: normalizeOptionalTextWithLimit(evidence.courseId, MAX_ID_LENGTH),
        subject: normalized.subject,
        knowledgePoint: { subject: normalized.subject, name: normalized.knowledgePointName },
        question,
        userAnswer: evidence.userAnswer,
        correctAnswer: evidence.correctAnswer,
        analysis: evidence.analysis,
        mistakeType: evidence.mistakeType,
      },
      client,
    );
    mistakeRecorded = true;
  }

  await client.studentBrainEvidence.create({
    data: {
      userId,
      source: evidence.source,
      sourceId: evidence.sourceId,
      knowledgePointId: knowledgePoint.id,
      result: evidence.result,
    },
  });

  return {
    processed: true,
    duplicate: false,
    knowledgePointName: normalized.knowledgePointName,
    subject: normalized.subject,
    result: evidence.result,
    delta: mastery.delta,
    masteryScore: mastery.mastery.masteryScore,
    mistakeRecorded,
  };
}

/**
 * 自动学习回流唯一入口。
 * 幂等：同一 (userId, source, sourceId) 只会真正计入一次（靠唯一索引 + 事务）。
 */
export async function processLearningEvidence(evidence: LearningEvidence): Promise<LearningEvidenceOutcome> {
  const normalized = validateEvidence(evidence);

  try {
    return await prisma.$transaction((tx) => applyEvidence(tx, evidence, normalized));
  } catch (error) {
    if (error instanceof StudentBrainValidationError) throw error;

    // 并发下同一 sourceId 同时进入：唯一索引会拒绝第二条，视为已处理（幂等命中）。
    if (isUniqueConstraintError(error)) {
      logger.info('Student Brain evidence skipped duplicate', {
        source: evidence.source,
        reason: 'unique_conflict',
      });
      return {
        processed: false,
        duplicate: true,
        knowledgePointName: normalized.knowledgePointName,
        subject: normalized.subject,
        result: evidence.result,
        delta: 0,
        masteryScore: null,
        mistakeRecorded: false,
      };
    }

    logger.warn('Student Brain evidence processing failed', {
      source: evidence.source,
      error: toLogError(error),
    });
    throw new StudentBrainStorageError('学习证据回流失败，请稍后重试。');
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const code = (error as { code?: unknown }).code;
  return code === 'P2002';
}
