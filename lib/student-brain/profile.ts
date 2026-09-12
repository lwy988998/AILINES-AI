/**
 * Student Brain v0.1 — StudentProfile 读写。
 *
 * 每个正式用户最多一条档案（userId 唯一）。
 * 更新采用「只覆盖显式传入的字段」策略：undefined = 不动，null = 清空。
 */

import { prisma } from '@/lib/db/prisma';
import { createLogger, toLogError } from '@/lib/log';
import { toStudentBrainProfile } from '@/lib/student-brain/context';
import type { StudentBrainProfile } from '@/lib/student-brain/context';
import { StudentBrainStorageError } from '@/lib/student-brain/errors';
import {
  normalizeDailyStudyMinutes,
  normalizeProfileSummary,
  normalizeProfileText,
  requireUserId,
} from '@/lib/student-brain/identity';

const logger = createLogger('student-brain');

const PROFILE_SELECT = {
  id: true,
  userId: true,
  currentGoal: true,
  currentFocus: true,
  educationLevel: true,
  learningStyle: true,
  preferredExplanationStyle: true,
  preferredDifficulty: true,
  dailyStudyMinutes: true,
  profileSummary: true,
  createdAt: true,
  updatedAt: true,
} as const;

export type StudentProfileInput = {
  currentGoal?: string | null;
  currentFocus?: string | null;
  educationLevel?: string | null;
  learningStyle?: string | null;
  preferredExplanationStyle?: string | null;
  preferredDifficulty?: string | null;
  dailyStudyMinutes?: number | string | null;
  profileSummary?: string | null;
};

/** 归一化后的档案字段：全部是标量，可同时用于 create 与 update。 */
export type NormalizedProfileFields = {
  currentGoal?: string | null;
  currentFocus?: string | null;
  educationLevel?: string | null;
  learningStyle?: string | null;
  preferredExplanationStyle?: string | null;
  preferredDifficulty?: string | null;
  dailyStudyMinutes?: number | null;
  profileSummary?: string | null;
};

function hasOwn(input: StudentProfileInput, key: keyof StudentProfileInput): boolean {
  return Object.prototype.hasOwnProperty.call(input, key);
}

/** 把入参转换成 Prisma 写库数据：只有显式出现的字段才会被写入。 */
function toUpdateData(input: StudentProfileInput): NormalizedProfileFields {
  const data: NormalizedProfileFields = {};

  if (hasOwn(input, 'currentGoal')) data.currentGoal = normalizeProfileText(input.currentGoal);
  if (hasOwn(input, 'currentFocus')) data.currentFocus = normalizeProfileText(input.currentFocus);
  if (hasOwn(input, 'educationLevel')) data.educationLevel = normalizeProfileText(input.educationLevel);
  if (hasOwn(input, 'learningStyle')) data.learningStyle = normalizeProfileText(input.learningStyle);
  if (hasOwn(input, 'preferredExplanationStyle')) data.preferredExplanationStyle = normalizeProfileText(input.preferredExplanationStyle);
  if (hasOwn(input, 'preferredDifficulty')) data.preferredDifficulty = normalizeProfileText(input.preferredDifficulty);
  if (hasOwn(input, 'dailyStudyMinutes')) data.dailyStudyMinutes = normalizeDailyStudyMinutes(input.dailyStudyMinutes);
  if (hasOwn(input, 'profileSummary')) data.profileSummary = normalizeProfileSummary(input.profileSummary);

  return data;
}

/** 读取档案，不存在返回 null（读操作不产生副作用）。 */
export async function getStudentProfile(userId: string): Promise<StudentBrainProfile | null> {
  const safeUserId = requireUserId(userId);

  try {
    const row = await prisma.studentProfile.findUnique({ where: { userId: safeUserId }, select: PROFILE_SELECT });
    return toStudentBrainProfile(row);
  } catch (error) {
    logger.error('get student profile failed', {
      operation: 'getStudentProfile',
      userId: safeUserId,
      error: toLogError(error),
    });
    throw new StudentBrainStorageError('学习档案暂时无法读取，请稍后重试。');
  }
}

/** 读取档案，不存在则创建空档案（幂等）。 */
export async function getOrCreateStudentProfile(userId: string): Promise<StudentBrainProfile> {
  const safeUserId = requireUserId(userId);

  try {
    const row = await prisma.studentProfile.upsert({
      where: { userId: safeUserId },
      create: { userId: safeUserId },
      update: {},
      select: PROFILE_SELECT,
    });
    return toStudentBrainProfile(row) as StudentBrainProfile;
  } catch (error) {
    logger.error('ensure student profile failed', {
      operation: 'getOrCreateStudentProfile',
      userId: safeUserId,
      error: toLogError(error),
    });
    throw new StudentBrainStorageError('学习档案暂时无法初始化，请稍后重试。');
  }
}

/** 更新档案（首次调用即创建）。空入参等同于「确保档案存在」。 */
export async function updateStudentProfile(userId: string, input: StudentProfileInput): Promise<StudentBrainProfile> {
  const safeUserId = requireUserId(userId);
  const data = toUpdateData(input);

  try {
    const row = await prisma.studentProfile.upsert({
      where: { userId: safeUserId },
      create: { userId: safeUserId, ...data },
      update: data,
      select: PROFILE_SELECT,
    });
    logger.info('student profile updated', {
      operation: 'updateStudentProfile',
      userId: safeUserId,
      fields: Object.keys(data),
    });
    return toStudentBrainProfile(row) as StudentBrainProfile;
  } catch (error) {
    logger.error('update student profile failed', {
      operation: 'updateStudentProfile',
      userId: safeUserId,
      error: toLogError(error),
    });
    throw new StudentBrainStorageError('学习档案保存失败，请稍后重试。');
  }
}
