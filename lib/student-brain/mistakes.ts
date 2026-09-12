/**
 * Student Brain v0.1 — 典型错误记录（MistakeRecord）写入。
 *
 * 安全约束：courseId 必须属于该用户，否则一律丢弃（避免把别人的课程挂到自己的错题上）；
 * knowledgePointId 由 subject + name 现场识别，知识库不存在时自动创建。
 */

import { prisma } from '@/lib/db/prisma';
import { createLogger, toLogError } from '@/lib/log';
import { toStudentBrainMistake } from '@/lib/student-brain/context';
import type { StudentBrainMistake } from '@/lib/student-brain/context';
import type { StudentBrainDbClient } from '@/lib/student-brain/db';
import { StudentBrainStorageError, StudentBrainValidationError } from '@/lib/student-brain/errors';
import { normalizeMistakeText, normalizeOptionalTextWithLimit, normalizeSubject, requireUserId } from '@/lib/student-brain/identity';
import { resolveKnowledgePoint } from '@/lib/student-brain/knowledge';
import { MAX_ID_LENGTH } from '@/lib/student-brain/limits';
import type { KnowledgePointInput } from '@/lib/student-brain/types';

const logger = createLogger('student-brain');

export type RecordMistakeInput = {
  userId: string;
  question: string;
  courseId?: string | null;
  subject?: string | null;
  knowledgePoint?: KnowledgePointInput | null;
  userAnswer?: string | null;
  correctAnswer?: string | null;
  analysis?: string | null;
  mistakeType?: string | null;
};

/** 只保留属于该用户的 courseId；否则记为 null 并留下告警日志。 */
async function resolveOwnedCourseId(
  userId: string,
  courseId: string | null,
  client: StudentBrainDbClient,
): Promise<string | null> {
  if (!courseId) return null;

  const course = await client.course.findFirst({ where: { id: courseId, userId }, select: { id: true } });
  if (!course) {
    logger.warn('mistake course ignored: not owned by user', { operation: 'recordMistake', userId, courseId });
    return null;
  }
  return course.id;
}

/**
 * 记录一条错题。
 * @param client 可选：传入调用方的事务客户端时，本函数加入该事务（用于原子组合）。
 */
export async function recordMistake(
  input: RecordMistakeInput,
  client: StudentBrainDbClient = prisma,
): Promise<StudentBrainMistake> {
  const userId = requireUserId(input.userId);

  const question = normalizeMistakeText(input.question);
  if (!question) throw new StudentBrainValidationError('错题题干不能为空。');

  const courseId = await resolveOwnedCourseId(userId, normalizeOptionalTextWithLimit(input.courseId, MAX_ID_LENGTH), client);
  const knowledgePoint = input.knowledgePoint
    ? await resolveKnowledgePoint(input.knowledgePoint, client)
    : null;

  try {
    const row = await client.mistakeRecord.create({
      data: {
        userId,
        courseId,
        subject: normalizeSubject(input.subject) ?? knowledgePoint?.subject ?? null,
        knowledgePointId: knowledgePoint?.id ?? null,
        question,
        userAnswer: normalizeMistakeText(input.userAnswer),
        correctAnswer: normalizeMistakeText(input.correctAnswer),
        analysis: normalizeMistakeText(input.analysis),
        mistakeType: normalizeOptionalTextWithLimit(input.mistakeType, 60),
      },
    });

    return toStudentBrainMistake(row);
  } catch (error) {
    logger.error('record mistake failed', {
      operation: 'recordMistake',
      userId,
      courseId,
      error: toLogError(error),
    });
    throw new StudentBrainStorageError('错题记录保存失败，请稍后重试。');
  }
}
