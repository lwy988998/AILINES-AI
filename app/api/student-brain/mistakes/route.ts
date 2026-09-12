/**
 * POST /api/student-brain/mistakes
 *
 * 记录一条典型错误。courseId 必须是当前用户自己的课程，否则会被忽略；
 * knowledgePoint 可选，传入 { subject, name } 时自动识别（不存在则创建）。
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth/currentUser';
import { withRequestLogging } from '@/lib/log-context';
import { recordMistake } from '@/lib/student-brain';
import type { KnowledgePointInput } from '@/lib/student-brain';
import {
  readJsonBody,
  readNestedRecord,
  readOptionalText,
  readRequiredText,
  studentBrainBadRequest,
  studentBrainErrorResponse,
  studentBrainUnauthorized,
} from '@/lib/student-brain/http';

type KnowledgePointRead = { ok: true; value: KnowledgePointInput | null } | { ok: false; error: string };

/** 读取可选的 knowledgePoint 子对象（{ subject, name, description? }）。 */
function readKnowledgePoint(body: Record<string, unknown>): KnowledgePointRead {
  const nested = readNestedRecord(body, 'knowledgePoint');
  if (!nested) return { ok: true, value: null };

  const subject = readRequiredText(nested, 'subject', '知识点学科');
  if (!subject.ok) return { ok: false, error: subject.error };

  const name = readRequiredText(nested, 'name', '知识点名称');
  if (!name.ok) return { ok: false, error: name.error };

  const description = readOptionalText(nested, 'description', '知识点说明');
  if (!description.ok) return { ok: false, error: description.error };

  return {
    ok: true,
    value: { subject: subject.value, name: name.value, description: description.value ?? undefined },
  };
}

export const POST = withRequestLogging(async (request: NextRequest) => {
  const user = await getCurrentUserFromRequest(request);
  if (!user) return studentBrainUnauthorized('请先登录后再记录错题。');

  const body = await readJsonBody(request);
  if (!body) return studentBrainBadRequest('请求内容格式不正确。');

  const question = readRequiredText(body, 'question', '错题题干');
  if (!question.ok) return studentBrainBadRequest(question.error);

  const courseId = readOptionalText(body, 'courseId', 'courseId');
  if (!courseId.ok) return studentBrainBadRequest(courseId.error);

  const subject = readOptionalText(body, 'subject', '学科');
  if (!subject.ok) return studentBrainBadRequest(subject.error);

  const userAnswer = readOptionalText(body, 'userAnswer', '学生答案');
  if (!userAnswer.ok) return studentBrainBadRequest(userAnswer.error);

  const correctAnswer = readOptionalText(body, 'correctAnswer', '正确答案');
  if (!correctAnswer.ok) return studentBrainBadRequest(correctAnswer.error);

  const analysis = readOptionalText(body, 'analysis', '解析');
  if (!analysis.ok) return studentBrainBadRequest(analysis.error);

  const mistakeType = readOptionalText(body, 'mistakeType', '错误类型');
  if (!mistakeType.ok) return studentBrainBadRequest(mistakeType.error);

  const knowledgePoint = readKnowledgePoint(body);
  if (!knowledgePoint.ok) return studentBrainBadRequest(knowledgePoint.error);

  try {
    const mistake = await recordMistake({
      userId: user.id,
      question: question.value,
      courseId: courseId.value,
      subject: subject.value,
      knowledgePoint: knowledgePoint.value,
      userAnswer: userAnswer.value,
      correctAnswer: correctAnswer.value,
      analysis: analysis.value,
      mistakeType: mistakeType.value,
    });

    return NextResponse.json({ ok: true, mistake });
  } catch (error) {
    return studentBrainErrorResponse(error, 'recordMistake');
  }
});
