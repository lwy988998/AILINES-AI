/**
 * Student Brain v0.1 — 对外快照构建 + AI 上下文生成（纯函数，不依赖数据库）。
 *
 * 这一层负责三件事：
 *   1. 把数据库行（含 Date）转换成可序列化的对外结构；
 *   2. 排序 + 按 STUDENT_BRAIN_LIMITS 截断，保证返回值永远是有界的；
 *   3. 生成给未来 AI Tutor / 课程生成 / 学习聊天直接注入的紧凑文本上下文。
 *
 * 排序与截断都放在这里（而不是只依赖数据库 orderBy / take），
 * 这样即使调用方传进来的是未排序、超量的数据，返回值依然稳定有界。
 */

import {
  MAX_PROFILE_SUMMARY_LENGTH,
  MAX_PROFILE_TEXT_LENGTH,
  MASTERY_STRENGTH_THRESHOLD,
  STUDENT_BRAIN_LIMITS,
  clampConfidence,
  clampCount,
  clampImportance,
  clampMasteryScore,
  takeLimit,
} from '@/lib/student-brain/limits';
import { masteryLevelOf } from '@/lib/student-brain/masteryScore';
import {
  MASTERY_LEVEL_LABELS,
  STUDENT_MEMORY_TYPE_LABELS,
  isStudentMemoryType,
} from '@/lib/student-brain/types';
import type { MasteryLevel, StudentMemoryType } from '@/lib/student-brain/types';

// ---------------------------------------------------------------------------
// 数据库行结构（只描述本模块真正读取的字段）
// ---------------------------------------------------------------------------

export type StudentProfileRow = {
  id: string;
  userId: string;
  currentGoal: string | null;
  currentFocus: string | null;
  educationLevel: string | null;
  learningStyle: string | null;
  preferredExplanationStyle: string | null;
  preferredDifficulty: string | null;
  dailyStudyMinutes: number | null;
  profileSummary: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type StudentMemoryRow = {
  id: string;
  userId: string;
  type: string;
  content: string;
  importance: number;
  confidence: number;
  source: string | null;
  sourceId: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type KnowledgeMasteryRow = {
  masteryScore: number;
  confidence: number;
  exposureCount: number;
  correctCount: number;
  incorrectCount: number;
  lastStudiedAt: Date | null;
  lastEvaluatedAt: Date | null;
  updatedAt: Date;
  knowledgePoint: {
    id: string;
    subject: string;
    name: string;
    description: string | null;
  };
};

export type MistakeRecordRow = {
  id: string;
  courseId: string | null;
  subject: string | null;
  knowledgePointId: string | null;
  question: string;
  userAnswer: string | null;
  correctAnswer: string | null;
  analysis: string | null;
  mistakeType: string | null;
  resolved: boolean;
  createdAt: Date;
};

// ---------------------------------------------------------------------------
// 对外结构
// ---------------------------------------------------------------------------

export type StudentBrainProfile = {
  id: string;
  userId: string;
  currentGoal: string | null;
  currentFocus: string | null;
  educationLevel: string | null;
  learningStyle: string | null;
  preferredExplanationStyle: string | null;
  preferredDifficulty: string | null;
  dailyStudyMinutes: number | null;
  profileSummary: string | null;
  updatedAt: string;
};

export type StudentBrainMemory = {
  id: string;
  type: StudentMemoryType;
  typeLabel: string;
  content: string;
  importance: number;
  confidence: number;
  source: string | null;
  sourceId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type StudentBrainMastery = {
  knowledgePointId: string;
  subject: string;
  name: string;
  description: string | null;
  masteryScore: number;
  masteryLevel: MasteryLevel;
  masteryLevelLabel: string;
  confidence: number;
  exposureCount: number;
  correctCount: number;
  incorrectCount: number;
  /** 正确率 0-1，保留两位小数；无记录时为 0。 */
  accuracy: number;
  lastStudiedAt: string | null;
};

export type StudentBrainMistake = {
  id: string;
  courseId: string | null;
  subject: string | null;
  knowledgePointId: string | null;
  question: string;
  userAnswer: string | null;
  correctAnswer: string | null;
  analysis: string | null;
  mistakeType: string | null;
  resolved: boolean;
  createdAt: string;
};

export type StudentBrainStats = {
  /** 已建立掌握度记录的知识点数量（不是知识库总量）。 */
  trackedKnowledgePointCount: number;
  activeMemoryCount: number;
  unresolvedMistakeCount: number;
};

export type StudentBrain = {
  userId: string;
  profile: StudentBrainProfile | null;
  memories: StudentBrainMemory[];
  /** 已掌握（masteryScore >= 60）。 */
  strengths: StudentBrainMastery[];
  /** 薄弱（有学习记录且 masteryScore < 60）。 */
  weaknesses: StudentBrainMastery[];
  /** 最近学习的知识点。 */
  knowledgeMastery: StudentBrainMastery[];
  recentMistakes: StudentBrainMistake[];
  stats: StudentBrainStats;
  limits: typeof STUDENT_BRAIN_LIMITS;
  generatedAt: string;
};

// ---------------------------------------------------------------------------
// 构建
// ---------------------------------------------------------------------------

export type BuildStudentBrainInput = {
  userId: string;
  profile: StudentProfileRow | null;
  memories: StudentMemoryRow[];
  /** 最近学习的知识点（用于 knowledgeMastery）。 */
  recentMastery: KnowledgeMasteryRow[];
  strengths: KnowledgeMasteryRow[];
  weaknesses: KnowledgeMasteryRow[];
  mistakes: MistakeRecordRow[];
  stats: StudentBrainStats;
  now?: Date;
};

function toIso(value: Date | null | undefined): string | null {
  return value instanceof Date ? value.toISOString() : null;
}

/** 时间降序：null 视为最旧。 */
function compareDateDesc(left: Date | null, right: Date | null): number {
  return (right?.getTime() ?? 0) - (left?.getTime() ?? 0);
}

function truncateText(value: string | null, maxLength: number): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
}

export function toStudentBrainProfile(row: StudentProfileRow | null): StudentBrainProfile | null {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.userId,
    currentGoal: truncateText(row.currentGoal, MAX_PROFILE_TEXT_LENGTH),
    currentFocus: truncateText(row.currentFocus, MAX_PROFILE_TEXT_LENGTH),
    educationLevel: truncateText(row.educationLevel, MAX_PROFILE_TEXT_LENGTH),
    learningStyle: truncateText(row.learningStyle, MAX_PROFILE_TEXT_LENGTH),
    preferredExplanationStyle: truncateText(row.preferredExplanationStyle, MAX_PROFILE_TEXT_LENGTH),
    preferredDifficulty: truncateText(row.preferredDifficulty, MAX_PROFILE_TEXT_LENGTH),
    dailyStudyMinutes: row.dailyStudyMinutes === null ? null : clampCount(row.dailyStudyMinutes),
    profileSummary: truncateText(row.profileSummary, MAX_PROFILE_SUMMARY_LENGTH),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toStudentBrainMemory(row: StudentMemoryRow): StudentBrainMemory {
  const type: StudentMemoryType = isStudentMemoryType(row.type) ? row.type : 'observation';
  return {
    id: row.id,
    type,
    typeLabel: STUDENT_MEMORY_TYPE_LABELS[type],
    content: row.content,
    importance: clampImportance(row.importance),
    confidence: clampConfidence(row.confidence),
    source: row.source,
    sourceId: row.sourceId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toStudentBrainMastery(row: KnowledgeMasteryRow): StudentBrainMastery {
  const exposureCount = clampCount(row.exposureCount);
  const correctCount = clampCount(row.correctCount);
  const incorrectCount = clampCount(row.incorrectCount);
  const masteryScore = clampMasteryScore(row.masteryScore);
  const masteryLevel = masteryLevelOf(masteryScore, exposureCount);

  return {
    knowledgePointId: row.knowledgePoint.id,
    subject: row.knowledgePoint.subject,
    name: row.knowledgePoint.name,
    description: row.knowledgePoint.description,
    masteryScore,
    masteryLevel,
    masteryLevelLabel: MASTERY_LEVEL_LABELS[masteryLevel],
    confidence: clampConfidence(row.confidence),
    exposureCount,
    correctCount,
    incorrectCount,
    accuracy: exposureCount > 0 ? Math.round((correctCount / exposureCount) * 100) / 100 : 0,
    lastStudiedAt: toIso(row.lastStudiedAt),
  };
}

export function toStudentBrainMistake(row: MistakeRecordRow): StudentBrainMistake {
  return {
    id: row.id,
    courseId: row.courseId,
    subject: row.subject,
    knowledgePointId: row.knowledgePointId,
    question: row.question,
    userAnswer: row.userAnswer,
    correctAnswer: row.correctAnswer,
    analysis: row.analysis,
    mistakeType: row.mistakeType,
    resolved: row.resolved,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * 组装完整 Student Brain：排序 → 截断 → 序列化。
 * 返回的每个数组都不会超过 STUDENT_BRAIN_LIMITS 中的对应上限。
 */
export function buildStudentBrainSnapshot(input: BuildStudentBrainInput): StudentBrain {
  const memories = takeLimit(
    [...input.memories]
      .filter((row) => row.active)
      .sort((left, right) => clampImportance(right.importance) - clampImportance(left.importance)
        || compareDateDesc(left.updatedAt, right.updatedAt)),
    STUDENT_BRAIN_LIMITS.memories,
  ).map(toStudentBrainMemory);

  const strengths = takeLimit(
    [...input.strengths]
      .filter((row) => clampMasteryScore(row.masteryScore) >= MASTERY_STRENGTH_THRESHOLD)
      .sort((left, right) => clampMasteryScore(right.masteryScore) - clampMasteryScore(left.masteryScore)
        || compareDateDesc(left.lastStudiedAt, right.lastStudiedAt)),
    STUDENT_BRAIN_LIMITS.strengths,
  ).map(toStudentBrainMastery);

  const weaknesses = takeLimit(
    [...input.weaknesses]
      .filter((row) => clampCount(row.exposureCount) > 0)
      .filter((row) => clampMasteryScore(row.masteryScore) < MASTERY_STRENGTH_THRESHOLD)
      .sort((left, right) => clampMasteryScore(left.masteryScore) - clampMasteryScore(right.masteryScore)
        || compareDateDesc(left.lastStudiedAt, right.lastStudiedAt)),
    STUDENT_BRAIN_LIMITS.weaknesses,
  ).map(toStudentBrainMastery);

  const knowledgeMastery = takeLimit(
    [...input.recentMastery].sort((left, right) => compareDateDesc(left.lastStudiedAt, right.lastStudiedAt)
      || compareDateDesc(left.updatedAt, right.updatedAt)),
    STUDENT_BRAIN_LIMITS.knowledgeMastery,
  ).map(toStudentBrainMastery);

  const recentMistakes = takeLimit(
    [...input.mistakes].sort((left, right) => compareDateDesc(left.createdAt, right.createdAt)),
    STUDENT_BRAIN_LIMITS.recentMistakes,
  ).map(toStudentBrainMistake);

  return {
    userId: input.userId,
    profile: toStudentBrainProfile(input.profile),
    memories,
    strengths,
    weaknesses,
    knowledgeMastery,
    recentMistakes,
    stats: {
      trackedKnowledgePointCount: clampCount(input.stats.trackedKnowledgePointCount),
      activeMemoryCount: clampCount(input.stats.activeMemoryCount),
      unresolvedMistakeCount: clampCount(input.stats.unresolvedMistakeCount),
    },
    limits: STUDENT_BRAIN_LIMITS,
    generatedAt: (input.now ?? new Date()).toISOString(),
  };
}

// ---------------------------------------------------------------------------
// AI 上下文（未来 AI Tutor / 课程生成 / 学习聊天统一从这里取学生信息）
// ---------------------------------------------------------------------------

function formatDay(value: string | null): string | null {
  return value ? value.slice(0, 10) : null;
}

function pushSection(lines: string[], title: string, items: string[]) {
  if (items.length === 0) return;
  lines.push(title);
  for (const item of items) lines.push(`- ${item}`);
}

/**
 * 把 Student Brain 压缩成可直接拼进 prompt 的中文文本块。
 * 空档案返回空字符串，调用方可以据此完全跳过注入。
 */
export function buildStudentBrainPromptContext(brain: StudentBrain): string {
  const lines: string[] = [];
  const profile = brain.profile;

  const profileLines: string[] = [];
  if (profile) {
    if (profile.currentGoal) profileLines.push(`当前学习目标：${profile.currentGoal}`);
    if (profile.currentFocus) profileLines.push(`当前重点：${profile.currentFocus}`);
    if (profile.educationLevel) profileLines.push(`学习阶段：${profile.educationLevel}`);
    if (profile.preferredExplanationStyle) profileLines.push(`偏好讲解方式：${profile.preferredExplanationStyle}`);
    if (profile.learningStyle) profileLines.push(`学习风格：${profile.learningStyle}`);
    if (profile.preferredDifficulty) profileLines.push(`偏好难度：${profile.preferredDifficulty}`);
    if (profile.dailyStudyMinutes) profileLines.push(`每日可用学习时间：约 ${profile.dailyStudyMinutes} 分钟`);
  }

  const memoryLines = takeLimit(brain.memories, STUDENT_BRAIN_LIMITS.contextMemories)
    .map((memory) => `[${memory.typeLabel}] ${memory.content}`);

  const strengthLines = takeLimit(brain.strengths, STUDENT_BRAIN_LIMITS.contextStrengths)
    .map((item) => `${item.subject} / ${item.name}（${item.masteryLevelLabel}，掌握度 ${item.masteryScore}）`);

  const weaknessLines = takeLimit(brain.weaknesses, STUDENT_BRAIN_LIMITS.contextWeaknesses)
    .map((item) => `${item.subject} / ${item.name}（${item.masteryLevelLabel}，掌握度 ${item.masteryScore}）`);

  const recentLines = takeLimit(brain.knowledgeMastery, STUDENT_BRAIN_LIMITS.contextRecentKnowledge)
    .map((item) => {
      const day = formatDay(item.lastStudiedAt);
      return day ? `${item.name}（最近 ${day}）` : item.name;
    });

  const mistakeLines = takeLimit(brain.recentMistakes, STUDENT_BRAIN_LIMITS.contextMistakes)
    .map((mistake) => {
      const subject = mistake.subject ? `[${mistake.subject}] ` : '';
      const type = mistake.mistakeType ? `（${mistake.mistakeType}）` : '';
      return `${subject}${mistake.question}${type}`;
    });

  pushSection(lines, '【学生档案】', profileLines);
  pushSection(lines, '【长期记忆】', memoryLines);
  pushSection(lines, '【已掌握】', strengthLines);
  pushSection(lines, '【待加强】', weaknessLines);
  pushSection(lines, '【近期学习】', recentLines);
  pushSection(lines, '【典型错误】', mistakeLines);

  if (lines.length === 0) return '';
  return ['【学生长期学习档案 Student Brain】', ...lines].join('\n');
}
