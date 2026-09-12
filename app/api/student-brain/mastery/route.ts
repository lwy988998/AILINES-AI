/**
 * POST /api/student-brain/mastery
 *
 * 上报一次学习结果，更新当前登录用户在某个知识点上的掌握度。
 * 知识点按 subject + name 识别，不存在时自动创建。
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth/currentUser';
import { withRequestLogging } from '@/lib/log-context';
import { isMasteryResult, updateKnowledgeMastery } from '@/lib/student-brain';
import {
  readJsonBody,
  readOptionalNumberLike,
  readOptionalText,
  readRequiredText,
  studentBrainBadRequest,
  studentBrainErrorResponse,
  studentBrainUnauthorized,
} from '@/lib/student-brain/http';

function parseStudiedAt(value: unknown): Date | undefined | null {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string') return null;

  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export const POST = withRequestLogging(async (request: NextRequest) => {
  const user = await getCurrentUserFromRequest(request);
  if (!user) return studentBrainUnauthorized('请先登录后再更新学习记录。');

  const body = await readJsonBody(request);
  if (!body) return studentBrainBadRequest('请求内容格式不正确。');

  if (!isMasteryResult(body.result)) {
    return studentBrainBadRequest('result 只能是 correct 或 incorrect。');
  }

  const subject = readRequiredText(body, 'subject', '知识点学科');
  if (!subject.ok) return studentBrainBadRequest(subject.error);

  const name = readRequiredText(body, 'name', '知识点名称');
  if (!name.ok) return studentBrainBadRequest(name.error);

  const description = readOptionalText(body, 'description', '知识点说明');
  if (!description.ok) return studentBrainBadRequest(description.error);

  const confidence = readOptionalNumberLike(body, 'confidence', 'confidence');
  if (!confidence.ok) return studentBrainBadRequest(confidence.error);

  const studiedAt = parseStudiedAt(body.studiedAt);
  if (studiedAt === null) return studentBrainBadRequest('studiedAt 需为合法的时间字符串。');

  try {
    const result = await updateKnowledgeMastery({
      userId: user.id,
      knowledgePoint: {
        subject: subject.value,
        name: name.value,
        description: description.value ?? undefined,
      },
      result: body.result,
      confidence: confidence.value,
      studiedAt,
    });

    return NextResponse.json({
      ok: true,
      created: result.created,
      delta: result.delta,
      mastery: result.mastery,
    });
  } catch (error) {
    return studentBrainErrorResponse(error, 'updateKnowledgeMastery');
  }
});
