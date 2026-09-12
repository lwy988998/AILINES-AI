/**
 * POST /api/learn/quiz-answer
 *
 * 学习小测作答上报 —— Student Brain 自动学习回流 v0.1 的第一个（也是本轮唯一）接入点。
 *
 * 关键设计：**判分在服务端完成**。
 * 客户端只上报「第几题、选了哪个选项」，正确答案来自服务端保存的 LearningSession.content.quiz，
 * 因此客户端无法伪造 result，SourceId 也由服务端推导（无法靠伪造 id 反复加分）。
 *
 * 安全：userId 只来自服务端 session；匿名用户直接跳过（原学习功能不受影响）；
 * 回流失败只记 warning，绝不影响用户的学习行为。
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth/currentUser';
import { getCourseOwnedByRequester } from '@/lib/course/courseRepository';
import { getLearningSession } from '@/lib/course/learningSessionRepository';
import { withRequestLogging } from '@/lib/log-context';
import { createLogger, toLogError } from '@/lib/log';
import { buildEvidenceSourceId, processLearningEvidence } from '@/lib/student-brain/evidence';

const logger = createLogger('api');

export const dynamic = 'force-dynamic';

type QuizAnswerBody = {
  courseId?: unknown;
  anonymousId?: unknown;
  goal?: unknown;
  mode?: unknown;
  phaseIndex?: unknown;
  phaseName?: unknown;
  topicIndex?: unknown;
  topicTitle?: unknown;
  questionIndex?: unknown;
  selectedIndex?: unknown;
};

function optionalString(value: unknown, maxLength = 500) {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : undefined;
}

function nonNegativeInt(value: unknown) {
  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value ?? ''), 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** 从服务端保存的学习内容里取出某一道题的判分依据。 */
function readQuizItem(content: unknown, questionIndex: number): { question: string; answerIndex: number; options: string[] } | null {
  const quiz = asRecord(content).quiz;
  if (!Array.isArray(quiz)) return null;

  const item = asRecord(quiz[questionIndex]);
  const question = typeof item.question === 'string' ? item.question.trim() : '';
  const options = Array.isArray(item.options) ? item.options.filter((option): option is string => typeof option === 'string') : [];
  const answerIndex = typeof item.answerIndex === 'number' ? item.answerIndex : -1;

  if (!question || options.length < 2 || !Number.isInteger(answerIndex) || answerIndex < 0 || answerIndex >= options.length) {
    return null;
  }
  return { question, answerIndex, options };
}

export const POST = withRequestLogging(async (request: NextRequest) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: '请求内容格式不正确。' }, { status: 400 });
  }

  const data = body && typeof body === 'object' ? body as QuizAnswerBody : {};
  const courseId = optionalString(data.courseId, 64);
  const anonymousId = optionalString(data.anonymousId, 64);
  const goal = optionalString(data.goal, 300) || '';
  const mode = optionalString(data.mode, 20);
  const phaseIndex = nonNegativeInt(data.phaseIndex);
  const topicIndex = nonNegativeInt(data.topicIndex);
  const phaseName = optionalString(data.phaseName, 300) || '';
  const topicTitle = optionalString(data.topicTitle, 300) || '';
  const questionIndex = nonNegativeInt(data.questionIndex);
  const selectedIndex = nonNegativeInt(data.selectedIndex);

  if (!goal || !phaseName || !topicTitle || !phaseIndex || !topicIndex || questionIndex === null || selectedIndex === null) {
    return NextResponse.json({ error: '作答参数不完整。' }, { status: 400 });
  }

  // 匿名用户：保持原有学习功能，不回流 Student Brain。
  const user = await getCurrentUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ ok: true, recorded: false, skipped: 'anonymous' });
  }

  try {
    let courseGoal = goal;

    if (courseId) {
      const course = await getCourseOwnedByRequester({ courseId, userId: user.id, anonymousId });
      if (!course) return NextResponse.json({ error: '你没有访问此内容的权限。' }, { status: 403 });
      courseGoal = course.goal || goal;
    }

    const session = await getLearningSession({
      courseId,
      anonymousId,
      goal,
      mode,
      phaseIndex,
      phaseName,
      topicIndex,
      topicTitle,
    }).catch((error) => {
      logger.warn('quiz answer session lookup failed', { operation: 'submitQuizAnswer', error: toLogError(error) });
      return null;
    });

    if (!session) {
      return NextResponse.json({ ok: true, recorded: false, skipped: 'no_session' });
    }

    const quizItem = readQuizItem(session.content, questionIndex);
    if (!quizItem) {
      return NextResponse.json({ ok: true, recorded: false, skipped: 'no_quiz' });
    }

    // 判分完全由服务端决定，客户端无法指定对错。
    const result = selectedIndex === quizItem.answerIndex ? 'correct' : 'incorrect';
    const knowledgePointName = session.topicTitle || topicTitle;

    const outcome = await processLearningEvidence({
      userId: user.id,
      source: 'quiz',
      sourceId: buildEvidenceSourceId({
        scope: `learn-quiz:${session.id}`,
        slot: `q${questionIndex}`,
        fingerprintSource: quizItem.question,
      }),
      result,
      // 学科取课程目标（服务端数据），并做归一化，避免同一学科分裂成多个知识点。
      subject: courseGoal,
      knowledgePointName,
      courseId: courseId || null,
      question: quizItem.question,
      userAnswer: quizItem.options[selectedIndex] ?? null,
      correctAnswer: quizItem.options[quizItem.answerIndex] ?? null,
      mistakeType: '小测答错',
    });

    return NextResponse.json({ ok: true, recorded: outcome.processed, duplicate: outcome.duplicate });
  } catch (error) {
    // 回流是增强功能：任何失败都不影响学生继续学习。
    logger.warn('quiz answer student brain reflow failed', { operation: 'submitQuizAnswer', error: toLogError(error) });
    return NextResponse.json({ ok: true, recorded: false, skipped: 'reflow_failed' });
  }
});
