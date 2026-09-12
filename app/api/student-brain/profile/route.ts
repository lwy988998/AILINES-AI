/**
 * POST /api/student-brain/profile
 *
 * 更新当前登录用户的学习档案（首次调用自动创建）。
 * 只更新显式传入的字段；传 null 表示清空该字段。
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth/currentUser';
import { withRequestLogging } from '@/lib/log-context';
import { updateStudentProfile } from '@/lib/student-brain';
import type { StudentProfileInput } from '@/lib/student-brain';
import {
  readJsonBody,
  readOptionalNumberLike,
  readOptionalText,
  studentBrainBadRequest,
  studentBrainErrorResponse,
  studentBrainUnauthorized,
} from '@/lib/student-brain/http';

/** 可直接写入档案的文本字段白名单。 */
const PROFILE_TEXT_FIELDS = [
  'currentGoal',
  'currentFocus',
  'educationLevel',
  'learningStyle',
  'preferredExplanationStyle',
  'preferredDifficulty',
  'profileSummary',
] as const;

export const POST = withRequestLogging(async (request: NextRequest) => {
  const user = await getCurrentUserFromRequest(request);
  if (!user) return studentBrainUnauthorized('请先登录后再更新学习档案。');

  const body = await readJsonBody(request);
  if (!body) return studentBrainBadRequest('请求内容格式不正确。');

  const patch: StudentProfileInput = {};

  for (const field of PROFILE_TEXT_FIELDS) {
    const read = readOptionalText(body, field);
    if (!read.ok) return studentBrainBadRequest(read.error);
    if (read.value !== undefined) patch[field] = read.value;
  }

  const dailyStudyMinutes = readOptionalNumberLike(body, 'dailyStudyMinutes', '每日学习时长');
  if (!dailyStudyMinutes.ok) return studentBrainBadRequest(dailyStudyMinutes.error);
  if (dailyStudyMinutes.value !== undefined) patch.dailyStudyMinutes = dailyStudyMinutes.value;

  try {
    const profile = await updateStudentProfile(user.id, patch);
    return NextResponse.json({ ok: true, profile });
  } catch (error) {
    return studentBrainErrorResponse(error, 'updateStudentProfile');
  }
});
