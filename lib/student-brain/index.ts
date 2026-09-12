/**
 * Student Brain v0.1 — 统一入口。
 *
 *   User → StudentProfile → KnowledgeMastery → StudentMemory → MistakeRecord
 *
 * 未来的课程生成、AI Tutor、学习聊天、复习计划都应该只通过这里了解学生：
 *
 *   const brain = await getStudentBrain(userId);              // 结构化数据
 *   const context = await getStudentBrainPromptContext(userId); // 可注入 prompt 的文本
 *
 * 所有返回都经过 STUDENT_BRAIN_LIMITS 截断，绝不会返回无限量数据。
 */

import { prisma } from '@/lib/db/prisma';
import { createLogger, toLogError } from '@/lib/log';
import { buildStudentBrainPromptContext, buildStudentBrainSnapshot } from '@/lib/student-brain/context';
import type { StudentBrain } from '@/lib/student-brain/context';
import { StudentBrainStorageError } from '@/lib/student-brain/errors';
import { requireUserId } from '@/lib/student-brain/identity';
import { MASTERY_STRENGTH_THRESHOLD, STUDENT_BRAIN_LIMITS } from '@/lib/student-brain/limits';

const logger = createLogger('student-brain');

/** Student Brain 当前版本（数据结构变更时递增，便于 AI 侧判断兼容性）。 */
export const STUDENT_BRAIN_VERSION = '0.1';

const KNOWLEDGE_POINT_SELECT = { select: { id: true, subject: true, name: true, description: true } } as const;

/**
 * 读取某个用户的完整 Student Brain。
 *
 * userId 必须来自服务端认证结果，服务层不会接受客户端直接传入的身份。
 * 查询按类别分别取「有界」的 top-N，最终由 buildStudentBrainSnapshot 再排序 + 截断。
 */
export async function getStudentBrain(userId: string): Promise<StudentBrain> {
  const safeUserId = requireUserId(userId);

  try {
    const [
      profile,
      memories,
      recentMastery,
      strengths,
      weaknesses,
      mistakes,
      trackedKnowledgePointCount,
      activeMemoryCount,
      unresolvedMistakeCount,
    ] = await Promise.all([
      prisma.studentProfile.findUnique({ where: { userId: safeUserId } }),
      prisma.studentMemory.findMany({
        where: { userId: safeUserId, active: true },
        orderBy: [{ importance: 'desc' }, { updatedAt: 'desc' }],
        take: STUDENT_BRAIN_LIMITS.memories,
      }),
      prisma.knowledgeMastery.findMany({
        where: { userId: safeUserId },
        orderBy: [{ lastStudiedAt: 'desc' }, { updatedAt: 'desc' }],
        take: STUDENT_BRAIN_LIMITS.knowledgeMastery,
        include: { knowledgePoint: KNOWLEDGE_POINT_SELECT },
      }),
      prisma.knowledgeMastery.findMany({
        where: { userId: safeUserId, masteryScore: { gte: MASTERY_STRENGTH_THRESHOLD } },
        orderBy: [{ masteryScore: 'desc' }, { lastStudiedAt: 'desc' }],
        take: STUDENT_BRAIN_LIMITS.strengths,
        include: { knowledgePoint: KNOWLEDGE_POINT_SELECT },
      }),
      prisma.knowledgeMastery.findMany({
        where: {
          userId: safeUserId,
          exposureCount: { gt: 0 },
          masteryScore: { lt: MASTERY_STRENGTH_THRESHOLD },
        },
        orderBy: [{ masteryScore: 'asc' }, { lastStudiedAt: 'desc' }],
        take: STUDENT_BRAIN_LIMITS.weaknesses,
        include: { knowledgePoint: KNOWLEDGE_POINT_SELECT },
      }),
      prisma.mistakeRecord.findMany({
        where: { userId: safeUserId },
        orderBy: { createdAt: 'desc' },
        take: STUDENT_BRAIN_LIMITS.recentMistakes,
      }),
      prisma.knowledgeMastery.count({ where: { userId: safeUserId } }),
      prisma.studentMemory.count({ where: { userId: safeUserId, active: true } }),
      prisma.mistakeRecord.count({ where: { userId: safeUserId, resolved: false } }),
    ]);

    return buildStudentBrainSnapshot({
      userId: safeUserId,
      profile,
      memories,
      recentMastery,
      strengths,
      weaknesses,
      mistakes,
      stats: {
        trackedKnowledgePointCount,
        activeMemoryCount,
        unresolvedMistakeCount,
      },
    });
  } catch (error) {
    logger.error('get student brain failed', {
      operation: 'getStudentBrain',
      userId: safeUserId,
      error: toLogError(error),
    });
    throw new StudentBrainStorageError('学习档案加载失败，请稍后重试。');
  }
}

/**
 * 生成可直接拼接进 AI prompt 的学生上下文文本。
 * 档案为空时返回空字符串，调用方可以据此跳过注入。
 */
export async function getStudentBrainPromptContext(userId: string): Promise<string> {
  const brain = await getStudentBrain(userId);
  return buildStudentBrainPromptContext(brain);
}

export { buildStudentBrainPromptContext, buildStudentBrainSnapshot } from '@/lib/student-brain/context';
export type {
  StudentBrain,
  StudentBrainMastery,
  StudentBrainMemory,
  StudentBrainMistake,
  StudentBrainProfile,
  StudentBrainStats,
} from '@/lib/student-brain/context';
export { STUDENT_BRAIN_LIMITS } from '@/lib/student-brain/limits';
export { masteryLevelOf, nextMasteryScore } from '@/lib/student-brain/masteryScore';
export { updateKnowledgeMastery } from '@/lib/student-brain/mastery';
export type { UpdateKnowledgeMasteryInput, UpdateKnowledgeMasteryResult } from '@/lib/student-brain/mastery';
export {
  LEARNING_EVIDENCE_SOURCES,
  buildEvidenceSourceId,
  isLearningEvidenceSource,
  normalizeSubject,
  processLearningEvidence,
} from '@/lib/student-brain/evidence';
export type { LearningEvidence, LearningEvidenceOutcome, LearningEvidenceSource } from '@/lib/student-brain/evidence';
export { addStudentMemory } from '@/lib/student-brain/memory';
export type { AddStudentMemoryInput, AddStudentMemoryResult } from '@/lib/student-brain/memory';
export { getOrCreateStudentProfile, getStudentProfile, updateStudentProfile } from '@/lib/student-brain/profile';
export type { StudentProfileInput } from '@/lib/student-brain/profile';
export { recordMistake } from '@/lib/student-brain/mistakes';
export type { RecordMistakeInput } from '@/lib/student-brain/mistakes';
export { resolveKnowledgePoint } from '@/lib/student-brain/knowledge';
export { StudentBrainError, StudentBrainStorageError, StudentBrainValidationError } from '@/lib/student-brain/errors';
export { isMasteryResult, isStudentMemoryType, STUDENT_MEMORY_TYPES } from '@/lib/student-brain/types';
export type { KnowledgePointInput, MasteryLevel, MasteryResult, StudentMemoryType } from '@/lib/student-brain/types';
