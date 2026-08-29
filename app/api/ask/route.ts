import { NextRequest, NextResponse } from 'next/server';
import { GenerateAskAnswerError, generateAskAnswerWithAI } from '@/lib/ai/generateAskAnswer';
import type { PlanMode } from '@/lib/ai/types';
import { createLogger, toLogError } from '@/lib/log';
import { withRequestLogging } from '@/lib/log-context';

const logger = createLogger('api');

export const POST = withRequestLogging(async (request: NextRequest) => {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: '请提供问题。' }, { status: 400 });
  }

  const goal = typeof body === 'object' && body !== null && 'goal' in body ? String(body.goal).trim() : '学习';
  const question = typeof body === 'object' && body !== null && 'question' in body ? String(body.question).trim() : '';
  const rawMode = typeof body === 'object' && body !== null && 'mode' in body ? String(body.mode).trim() : 'deep';
  const mode: PlanMode = rawMode === 'lite' ? 'lite' : 'deep';

  if (!question) {
    return NextResponse.json({ error: '请提供问题。' }, { status: 400 });
  }

  try {
    const answer = await generateAskAnswerWithAI(goal, question, mode);
    return NextResponse.json({ answer });
  } catch (error) {
    const type = error instanceof GenerateAskAnswerError ? error.type : 'unknown';
    logger.warn('Ask API fallback', { errorType: type, mode, questionLength: question.length, error: toLogError(error) });
    return NextResponse.json({
      error: '回答暂未生成完成，请稍后重试。',
    }, { status: error instanceof GenerateAskAnswerError ? error.status : 502 });
  }
});
