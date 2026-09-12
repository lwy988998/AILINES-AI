// AILINES AI — /api/learn/quiz-answer 路由测试（真实 SQLite + 真实 route handler）
//
// 覆盖：服务端判分、客户端无法伪造对错与 userId、重复提交只计一次、
//       匿名跳过、无会话跳过、越权 403、回流失败不影响响应。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

register(new URL('./alias-loader.mjs', import.meta.url));

const ROOT = path.resolve(import.meta.dirname, '..');
const tempDir = mkdtempSync(path.join(tmpdir(), 'ailines-quizroute-'));
const logPath = path.join(tempDir, 'migrate.log');
const DATABASE_URL = `file:${path.join(tempDir, 'quizroute.db').split(path.sep).join('/')}`;

const QUIZ = [
  { question: 'await 之后的代码什么时候执行？', options: ['立刻并行执行', '等 await 的对象完成后继续', '被完全跳过', '在另一个线程执行'], answerIndex: 1, explanation: 'await 会挂起当前协程。' },
  { question: 'async def 调用后返回什么？', options: ['函数结果', '协程对象', 'undefined', 'Promise'], answerIndex: 1, explanation: '返回协程对象。' },
  { question: '想在等待时不阻塞事件循环，应该用什么？', options: ['time.sleep', 'asyncio.sleep', 'while 循环', 'requests.get'], answerIndex: 1, explanation: '应使用异步版等待。' },
];

let prisma;
let route;
let NextRequest;
let sessionApi;
let learningSessionApi;
let brain;
let userA;
let userB;
let courseA;
let courseB;
let cookieA;
let cookieB;

function chatBody(overrides = {}) {
  return {
    courseId: courseA.id,
    goal: '学习 Python Web 开发',
    mode: 'deep',
    phaseIndex: 1,
    phaseName: '异步编程',
    topicIndex: 1,
    topicTitle: 'async/await',
    questionIndex: 0,
    selectedIndex: 1,
    ...overrides,
  };
}

async function submit(cookie, body) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const request = new NextRequest('http://localhost:3000/api/learn/quiz-answer', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const response = await route.POST(request);
  return { status: response.status, data: await response.json() };
}

async function masteryOf(userId) {
  return prisma.knowledgeMastery.findFirst({
    where: { userId, knowledgePoint: { name: 'async/await' } },
    select: { masteryScore: true, exposureCount: true, correctCount: true, incorrectCount: true },
  });
}

before(async () => {
  process.env.DATABASE_URL = DATABASE_URL;
  process.env.NODE_ENV = 'development';

  const logFd = openSync(logPath, 'w');
  const migrate = spawnSync(
    process.execPath,
    [path.join(ROOT, 'node_modules', 'prisma', 'build', 'index.js'), 'migrate', 'deploy'],
    { cwd: ROOT, env: { ...process.env, DATABASE_URL }, stdio: ['ignore', logFd, logFd] },
  );
  closeSync(logFd);
  if (migrate.status !== 0) {
    const tail = readFileSync(logPath, 'utf8').split('\n').slice(-25).join('\n');
    assert.fail(`prisma migrate deploy 失败（exit ${migrate.status}）：\n${tail}`);
  }

  ({ prisma } = await import('../lib/db/prisma.ts'));
  const nextServer = await import('next/server');
  NextRequest = nextServer.NextRequest;
  route = await import('../app/api/learn/quiz-answer/route.ts');
  sessionApi = await import('../lib/auth/session.ts');
  learningSessionApi = await import('../lib/course/learningSessionRepository.ts');
  brain = await import('../lib/student-brain/index.ts');

  userA = await prisma.user.create({ data: { email: 'quiz-a@example.com', passwordHash: 'x', membershipTier: 'pro' }, select: { id: true } });
  userB = await prisma.user.create({ data: { email: 'quiz-b@example.com', passwordHash: 'x', membershipTier: 'pro' }, select: { id: true } });

  cookieA = `ailines_session=${(await sessionApi.createSession(userA.id)).token}`;
  cookieB = `ailines_session=${(await sessionApi.createSession(userB.id)).token}`;

  courseA = await prisma.course.create({
    data: { userId: userA.id, goal: '学习 Python Web 开发', mode: 'deep', title: 'Python Web 开发' },
    select: { id: true },
  });
  courseB = await prisma.course.create({
    data: { userId: userB.id, goal: '学习 Python Web 开发', mode: 'deep', title: 'Python Web 开发' },
    select: { id: true },
  });

  for (const course of [courseA, courseB]) {
    await learningSessionApi.upsertLearningSession({
      courseId: course.id,
      goal: '学习 Python Web 开发',
      mode: 'deep',
      phaseIndex: 1,
      phaseName: '异步编程',
      topicIndex: 1,
      topicTitle: 'async/await',
      title: 'async 与 await：AILINES AI 整合课程',
      summary: '本节讲 async/await。',
      content: {
        title: 'async 与 await：AILINES AI 整合课程',
        summary: '本节讲 async/await。',
        keyConcepts: ['协程', '事件循环'],
        lessonSteps: [],
        examples: [],
        practice: [],
        commonMistakes: [],
        checkpoint: [],
        quiz: QUIZ,
        resourceSummary: '',
        references: [],
      },
      references: [],
      source: 'ai',
    });
  }
});

after(async () => {
  if (prisma) await prisma.$disconnect();
  rmSync(tempDir, { recursive: true, force: true });
});

test('已登录 + 正确答案：服务端判为 correct，掌握度上升', async () => {
  const { status, data } = await submit(cookieA, chatBody({ questionIndex: 0, selectedIndex: 1 }));

  assert.equal(status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.recorded, true);
  assert.equal(data.duplicate, false);
  // 响应里不允许出现任何画像数据
  assert.deepEqual(Object.keys(data).sort(), ['duplicate', 'ok', 'recorded']);

  const mastery = await masteryOf(userA.id);
  assert.ok(mastery.masteryScore > 0);
  assert.equal(mastery.correctCount, 1);
  assert.equal(mastery.exposureCount, 1);
});

test('已登录 + 错误答案：掌握度下降并生成错题，且选项文本被记录', async () => {
  // 先把掌握度抬起来
  await brain.processLearningEvidence({
    userId: userA.id,
    source: 'quiz',
    sourceId: 'warmup-a',
    result: 'correct',
    subject: '学习 Python Web 开发',
    knowledgePointName: 'async/await',
  });
  const before = await masteryOf(userA.id);

  const { status, data } = await submit(cookieA, chatBody({ questionIndex: 1, selectedIndex: 0 }));
  assert.equal(status, 200);
  assert.equal(data.recorded, true);

  const after = await masteryOf(userA.id);
  assert.ok(after.masteryScore < before.masteryScore, `应下降：${before.masteryScore} → ${after.masteryScore}`);
  assert.equal(after.incorrectCount, 1);

  const mistake = await prisma.mistakeRecord.findFirst({ where: { userId: userA.id } });
  assert.ok(mistake, '答错应生成错题');
  assert.equal(mistake.courseId, courseA.id);
  assert.equal(mistake.question, QUIZ[1].question);
  assert.equal(mistake.userAnswer, QUIZ[1].options[0]);
  assert.equal(mistake.correctAnswer, QUIZ[1].options[1]);
});

test('客户端无法伪造对错：body 里塞 result=correct 但选项是错的，仍判为 incorrect', async () => {
  const beforeMistakes = await prisma.mistakeRecord.count({ where: { userId: userA.id } });
  const before = await masteryOf(userA.id);

  const { status } = await submit(cookieA, chatBody({
    questionIndex: 2,
    selectedIndex: 0,          // 正确答案是 1
    result: 'correct',         // 伪造，应被忽略
    correct: true,
  }));

  assert.equal(status, 200);
  const after = await masteryOf(userA.id);
  assert.ok(after.masteryScore < before.masteryScore, '伪造 result 不应生效');
  assert.equal(after.incorrectCount, before.incorrectCount + 1);
  assert.equal(await prisma.mistakeRecord.count({ where: { userId: userA.id } }), beforeMistakes + 1);
});

test('客户端伪造 userId 无效：A 的作答只改 A 的 Student Brain', async () => {
  const beforeB = await prisma.knowledgeMastery.count({ where: { userId: userB.id } });

  const { status } = await submit(cookieA, chatBody({
    questionIndex: 0,
    selectedIndex: 0,
    userId: userB.id,          // 伪造，应被忽略
    anonymousId: 'attacker',
  }));

  assert.equal(status, 200);
  assert.equal(await prisma.knowledgeMastery.count({ where: { userId: userB.id } }), beforeB, 'B 不应有任何变化');
  assert.equal(await prisma.studentBrainEvidence.count({ where: { userId: userB.id } }), 0);
  assert.ok(await prisma.studentBrainEvidence.count({ where: { userId: userA.id } }) > 0);
});

test('重复提交同一题：只计入一次', async () => {
  const beforeEvidence = await prisma.studentBrainEvidence.count({ where: { userId: userB.id } });

  const first = await submit(cookieB, chatBody({ courseId: courseB.id, questionIndex: 0, selectedIndex: 1 }));
  const second = await submit(cookieB, chatBody({ courseId: courseB.id, questionIndex: 0, selectedIndex: 1 }));
  const third = await submit(cookieB, chatBody({ courseId: courseB.id, questionIndex: 0, selectedIndex: 1 }));

  assert.equal(first.data.recorded, true);
  assert.equal(second.data.recorded, false);
  assert.equal(second.data.duplicate, true);
  assert.equal(third.data.recorded, false);

  assert.equal(await prisma.studentBrainEvidence.count({ where: { userId: userB.id } }), beforeEvidence + 1);
  const mastery = await masteryOf(userB.id);
  assert.equal(mastery.exposureCount, 1, '重复提交不应重复累计曝光');
  assert.equal(mastery.correctCount, 1);
});

test('匿名用户：返回 200 但跳过回流，不产生任何 Student Brain 数据', async () => {
  const before = await prisma.studentBrainEvidence.count();

  const { status, data } = await submit(null, chatBody({ questionIndex: 0, selectedIndex: 1 }));

  assert.equal(status, 200);
  assert.equal(data.ok, true);
  assert.equal(data.recorded, false);
  assert.equal(data.skipped, 'anonymous');
  assert.equal(await prisma.studentBrainEvidence.count(), before, '匿名不应写入任何证据');
});

test('找不到学习内容：跳过回流而不是报错', async () => {
  const { status, data } = await submit(cookieA, chatBody({ phaseIndex: 9, topicIndex: 9 }));
  assert.equal(status, 200);
  assert.equal(data.skipped, 'no_session');
});

test('作答参数不完整：返回 400', async () => {
  const { status } = await submit(cookieA, chatBody({ questionIndex: undefined }));
  assert.equal(status, 400);
});

test('越权：使用别人的 courseId 返回 403', async () => {
  const { status } = await submit(cookieB, chatBody({ courseId: courseA.id }));
  assert.equal(status, 403);
});

test('回流失败不影响用户：证据表不可用时仍返回 200', async () => {
  await prisma.$executeRawUnsafe('ALTER TABLE "StudentBrainEvidence" RENAME TO "StudentBrainEvidence_bak"');
  try {
    const { status, data } = await submit(cookieA, chatBody({ questionIndex: 1, selectedIndex: 1 }));
    assert.equal(status, 200, '回流失败不得让接口失败');
    assert.equal(data.ok, true);
    assert.equal(data.recorded, false);
    assert.equal(data.skipped, 'reflow_failed');
  } finally {
    await prisma.$executeRawUnsafe('ALTER TABLE "StudentBrainEvidence_bak" RENAME TO "StudentBrainEvidence"');
  }
});

test('闭环：小测答错后，AI Tutor 读到的画像包含该知识点的薄弱记录', async () => {
  const context = await brain.getStudentBrainPromptContext(userA.id);
  assert.ok(context.includes('async/await'), '画像应包含该知识点');
  assert.ok(context.includes('【待加强】'), '应出现待加强段落');
  assert.ok(context.includes('【典型错误】'), '应出现典型错误段落');
});
