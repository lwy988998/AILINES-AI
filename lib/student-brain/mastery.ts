/**
 * Student Brain v0.1 — 知识掌握度更新。
 *
 * 统一入口 updateKnowledgeMastery()：
 *   输入 userId + knowledgePoint + result(±confidence)
 *   自动维护 exposureCount / correctCount / incorrectCount / masteryScore / lastStudiedAt
 *
 * 「读现有掌握度 → 计算新分 → 写回」放在同一个交互式事务里，
 * 避免并发请求把计数器和分数算错。
 */

import { prisma } from '@/lib/db/prisma';
import { createLogger, toLogError } from '@/lib/log';
import { toStudentBrainMastery } from '@/lib/student-brain/context';
import type { StudentBrainMastery } from '@/lib/student-brain/context';
import { StudentBrainStorageError, StudentBrainValidationError } from '@/lib/student-brain/errors';
import { normalizeOptionalNumber, requireUserId } from '@/lib/student-brain/identity';
import { resolveKnowledgePoint } from '@/lib/student-brain/knowledge';
import { clampConfidence } from '@/lib/student-brain/limits';
import { DEFAULT_JUDGEMENT_CONFIDENCE, nextMasteryScore } from '@/lib/student-brain/masteryScore';
import { isMasteryResult } from '@/lib/student-brain/types';
import type { KnowledgePointInput, MasteryResult } from '@/lib/student-brain/types';

const logger = createLogger('student-brain');

const MASTERY_INCLUDE = {
  knowledgePoint: { select: { id: true, subject: true, name: true, description: true } },
} as const;

export type UpdateKnowledgeMasteryInput = {
  userId: string;
  /** 知识点：学科 + 名称（不存在会自动创建）。 */
  knowledgePoint: KnowledgePointInput;
  /** 本次学习结果。 */
  result: MasteryResult;
  /** 本次判定的可信度 0-1，缺省 0.6，仅影响分数变化幅度。 */
  confidence?: number | string | null;
  /** 学习发生时间，缺省为当前时间。 */
  studiedAt?: Date;
};

export type UpdateKnowledgeMasteryResult = {
  /** 是否首次为该知识点建立掌握度记录。 */
  created: boolean;
  /** 本次实际分数变化量。 */
  delta: number;
  mastery: StudentBrainMastery;
};

export async function updateKnowledgeMastery(input: UpdateKnowledgeMasteryInput): Promise<UpdateKnowledgeMasteryResult> {
  const userId = requireUserId(input.userId);

  if (!isMasteryResult(input.result)) {
    throw new StudentBrainValidationError('学习结果只能是 correct 或 incorrect。');
  }

  const judgementConfidence = clampConfidence(
    normalizeOptionalNumber(input.confidence, 'confidence') ?? DEFAULT_JUDGEMENT_CONFIDENCE,
  );
  const studiedAt = input.studiedAt instanceof Date ? input.studiedAt : new Date();
  const isCorrect = input.result === 'correct';

  try {
    return await prisma.$transaction(async (tx) => {
      const knowledgePoint = await resolveKnowledgePoint(input.knowledgePoint, tx);
      const existing = await tx.knowledgeMastery.findUnique({
        where: { userId_knowledgePointId: { userId, knowledgePointId: knowledgePoint.id } },
        select: { masteryScore: true, confidence: true },
      });

      const update = nextMasteryScore({
        masteryScore: existing?.masteryScore ?? 0,
        confidence: existing?.confidence ?? 0,
        judgementConfidence,
        result: input.result,
      });

      const row = await tx.knowledgeMastery.upsert({
        where: { userId_knowledgePointId: { userId, knowledgePointId: knowledgePoint.id } },
        create: {
          userId,
          knowledgePointId: knowledgePoint.id,
          masteryScore: update.masteryScore,
          confidence: update.confidence,
          exposureCount: 1,
          correctCount: isCorrect ? 1 : 0,
          incorrectCount: isCorrect ? 0 : 1,
          lastStudiedAt: studiedAt,
          lastEvaluatedAt: studiedAt,
        },
        update: {
          masteryScore: update.masteryScore,
          confidence: update.confidence,
          exposureCount: { increment: 1 },
          ...(isCorrect ? { correctCount: { increment: 1 } } : { incorrectCount: { increment: 1 } }),
          lastStudiedAt: studiedAt,
          lastEvaluatedAt: studiedAt,
        },
        include: MASTERY_INCLUDE,
      });

      return {
        created: !existing,
        delta: update.delta,
        mastery: toStudentBrainMastery(row),
      };
    });
  } catch (error) {
    if (error instanceof StudentBrainValidationError) throw error;
    logger.error('update knowledge mastery failed', {
      operation: 'updateKnowledgeMastery',
      userId,
      subject: input.knowledgePoint?.subject,
      result: input.result,
      error: toLogError(error),
    });
    throw new StudentBrainStorageError('知识点掌握度更新失败，请稍后重试。');
  }
}
