/**
 * POST /api/student-brain/memory
 *
 * 为当前登录用户新增一条长期记忆。
 * 重复内容（归一化后一致）不会重复插入，只做重要度 / 置信度合并。
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth/currentUser';
import { withRequestLogging } from '@/lib/log-context';
import { addStudentMemory } from '@/lib/student-brain';
import {
  readJsonBody,
  readOptionalNumberLike,
  readOptionalText,
  readRequiredText,
  studentBrainBadRequest,
  studentBrainErrorResponse,
  studentBrainUnauthorized,
} from '@/lib/student-brain/http';

export const POST = withRequestLogging(async (request: NextRequest) => {
  const user = await getCurrentUserFromRequest(request);
  if (!user) return studentBrainUnauthorized('请先登录后再保存学习记忆。');

  const body = await readJsonBody(request);
  if (!body) return studentBrainBadRequest('请求内容格式不正确。');

  const content = readRequiredText(body, 'content', '记忆内容');
  if (!content.ok) return studentBrainBadRequest(content.error);

  const type = readOptionalText(body, 'type', '记忆类型');
  if (!type.ok) return studentBrainBadRequest(type.error);

  const importance = readOptionalNumberLike(body, 'importance', 'importance');
  if (!importance.ok) return studentBrainBadRequest(importance.error);

  const confidence = readOptionalNumberLike(body, 'confidence', 'confidence');
  if (!confidence.ok) return studentBrainBadRequest(confidence.error);

  const source = readOptionalText(body, 'source', 'source');
  if (!source.ok) return studentBrainBadRequest(source.error);

  const sourceId = readOptionalText(body, 'sourceId', 'sourceId');
  if (!sourceId.ok) return studentBrainBadRequest(sourceId.error);

  try {
    const result = await addStudentMemory({
      userId: user.id,
      content: content.value,
      type: type.value,
      importance: importance.value,
      confidence: confidence.value,
      source: source.value,
      sourceId: sourceId.value,
    });

    return NextResponse.json({
      ok: true,
      created: result.created,
      duplicate: result.duplicate,
      importanceUpgraded: result.importanceUpgraded,
      memory: result.memory,
    });
  } catch (error) {
    return studentBrainErrorResponse(error, 'addStudentMemory');
  }
});
