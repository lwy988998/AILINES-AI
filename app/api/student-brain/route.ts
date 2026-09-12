/**
 * GET /api/student-brain
 *
 * 读取「当前登录用户」的 Student Brain。
 *
 * 安全：userId 只来自服务端会话（session cookie），
 * 客户端即使传入 ?userId=xxx 也会被完全忽略，无法读取他人档案。
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth/currentUser';
import { withRequestLogging } from '@/lib/log-context';
import { STUDENT_BRAIN_VERSION, getStudentBrain } from '@/lib/student-brain';
import { studentBrainErrorResponse, studentBrainUnauthorized } from '@/lib/student-brain/http';

export const GET = withRequestLogging(async (request: NextRequest) => {
  const user = await getCurrentUserFromRequest(request);
  if (!user) return studentBrainUnauthorized('请先登录后查看学习档案。');

  try {
    const brain = await getStudentBrain(user.id);
    return NextResponse.json({ ok: true, version: STUDENT_BRAIN_VERSION, brain });
  } catch (error) {
    return studentBrainErrorResponse(error, 'getStudentBrain');
  }
});
