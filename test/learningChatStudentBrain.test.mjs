// AILINES AI — Student Brain → learning-chat 接入测试（真实 SQLite + 真实 route handler + mock AI provider）
//
// 覆盖：有画像注入 / 无画像正常 / 画像查询失败不影响回答 / 匿名不读正式用户画像 /
//       用户隔离（含客户端伪造 userId）/ 响应不泄露画像原始数据。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

register(new URL('./alias-loader.mjs', import.meta.url));

const ROOT = path.resolve(import.meta.dirname, '..');
const tempDir = mkdtempSync(path.join(tmpdir(), 'ailines-tutor-'));
const logPath = path.join(tempDir, 'migrate.log');
const DATABASE_URL = `file:${path.join(tempDir, 'tutor.db').split(path.sep).join('/')}`;

const MARK_A = '（A 专属）';
const MARK_B = '（B 专属）';

let prisma;
let route;
let NextRequest;
let brainApi;
let userA;
let userB;
let userC;
let cookieA;
let cookieB;

function installFetchMock() {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const record = { url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(record);

    if (record.url.includes('/chat/completions')) {
      return new Response(JSON.stringify({
        choices: [{ message: { role: 'assistant', content: JSON.stringify({ answer: '这是模拟回答。', references: [] }) } }],
      }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return new Response('{"error":"search provider unavailable"}', { status: 503 });
  };
  return {
    calls,
    reset: () => { calls.length = 0; },
    restore: () => { globalThis.fetch = originalFetch; },
  };
}

let fetchMock;

function aiSystemPrompt(calls) {
  const call = calls.find((item) => item.url.includes('/chat/completions'));
  assert.ok(call, '应发生一次 AI 请求');
  const messages = call.body?.messages || [];
  const system = messages.find((message) => message.role === 'system');
  assert.ok(system, 'AI 请求应包含 system 消息');
  return { system: String(system.content), messages, call };
}

async function postChat({ cookie, body }) {
  const headers = { 'Content-Type': 'application/json' };
  if (cookie) headers.Cookie = cookie;
  const request = new NextRequest('http://localhost:3000/api/learning-chat', {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  const response = await route.POST(request);
  return { status: response.status, data: await response.json() };
}

before(async () => {
  process.env.DATABASE_URL = DATABASE_URL;
  process.env.NODE_ENV = 'development';

  // AI provider 指向本地假地址（由 fetch mock 拦截），关闭重试以固定调用次数
  process.env.AI_BASE_URL = 'http://127.0.0.1:4899/v1';
  process.env.AI_API_KEY = 'test-key';
  process.env.AI_MODEL = 'gpt-test';
  process.env.AI_PROVIDER = 'mock-primary';
  process.env.AI_RETRY_ATTEMPTS = '1';
  process.env.AI_RETRY_BACKOFF_MS = '1';
  process.env.AI_CONTEXTUAL_CHAT_TIMEOUT_MS = '5000';
  // 搜索 provider 无 key：searchResources 会立刻失败，走 route 内已有的 [] 兜底
  delete process.env.BOCHA_API_KEY;
  delete process.env.BOCHA_API_KEY_BACKUP;
  delete process.env.TAVILY_API_KEY;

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
  route = await import('../app/api/learning-chat/route.ts');
  const sessionApi = await import('../lib/auth/session.ts');
  brainApi = await import('../lib/student-brain/index.ts');

  userA = await prisma.user.create({ data: { email: 'tutor-a@example.com', passwordHash: 'x', membershipTier: 'pro' }, select: { id: true } });
  userB = await prisma.user.create({ data: { email: 'tutor-b@example.com', passwordHash: 'x', membershipTier: 'pro' }, select: { id: true } });
  userC = await prisma.user.create({ data: { email: 'tutor-c@example.com', passwordHash: 'x', membershipTier: 'pro' }, select: { id: true } });

  cookieA = `ailines_session=${(await sessionApi.createSession(userA.id)).token}`;
  cookieB = `ailines_session=${(await sessionApi.createSession(userB.id)).token}`;

  // A：目标 / 偏好 / 薄弱 / 优势 / 长期记忆 / 错题 全都有
  await brainApi.updateStudentProfile(userA.id, {
    currentGoal: `掌握 Python 异步编程${MARK_A}`,
    preferredExplanationStyle: `先举现实案例，再解释原理${MARK_A}`,
  });
  await brainApi.addStudentMemory({ userId: userA.id, content: `用户容易混淆同步执行与异步执行的顺序${MARK_A}`, type: 'weakness', importance: 9 });
  for (let i = 0; i < 8; i += 1) {
    await brainApi.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: 'Python 基础', name: '变量与类型' }, result: 'correct' });
  }
  await brainApi.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: 'Python 异步', name: `async await 执行顺序${MARK_A}` }, result: 'incorrect' });
  await brainApi.recordMistake({ userId: userA.id, question: `await 之后的执行顺序判断错误${MARK_A}`, subject: 'Python' });

  // B：内容与 A 完全不同，用于验证隔离
  await brainApi.updateStudentProfile(userB.id, { currentGoal: `拿下数学中考${MARK_B}` });
  await brainApi.addStudentMemory({ userId: userB.id, content: `B 的专属长期记忆内容${MARK_B}`, type: 'goal', importance: 8 });
  await brainApi.updateKnowledgeMastery({ userId: userB.id, knowledgePoint: { subject: '数学', name: `一元二次方程${MARK_B}` }, result: 'incorrect' });

  fetchMock = installFetchMock();
});

after(async () => {
  fetchMock?.restore();
  if (prisma) await prisma.$disconnect();
  rmSync(tempDir, { recursive: true, force: true });
});

const CHAT_BODY = {
  question: '给我讲讲 async 和 await。',
  pageType: 'learn',
  goal: '学习 Python Web 开发',
  mode: 'deep',
  phaseName: '异步编程',
  topic: 'async 与 await',
  contextTitle: 'async 与 await',
  contextSummary: 'async 函数与 await 表达式的基本用法',
  messages: [],
};

test('已登录 + 有画像：system prompt 注入该用户画像，响应正常且不泄露画像', async () => {
  fetchMock.reset();
  const { status, data } = await postChat({ cookie: cookieA, body: CHAT_BODY });

  assert.equal(status, 200);
  assert.equal(data.answer, '这是模拟回答。');

  const { system, messages } = aiSystemPrompt(fetchMock.calls);
  assert.ok(system.includes('【学生长期学习画像】'));
  assert.ok(system.includes(`掌握 Python 异步编程${MARK_A}`), '应包含该用户学习目标');
  assert.ok(system.includes('先举现实案例，再解释原理'), '应包含讲解偏好');
  assert.ok(system.includes('async await 执行顺序'), '应包含薄弱知识点');
  assert.ok(system.includes('变量与类型'), '应包含优势知识点');
  assert.ok(system.includes('用户容易混淆同步执行与异步执行'), '应包含长期记忆');
  assert.ok(system.includes('【教学原则】'));
  assert.ok(system.includes('学生当前明确的请求优先于任何历史偏好'));

  // 画像只出现在 system 消息里，不出现在 user 消息里
  const userMessage = messages.find((message) => message.role === 'user');
  assert.equal(String(userMessage.content).includes(MARK_A), false);

  // 响应体不携带任何画像数据
  assert.deepEqual(Object.keys(data).sort(), ['answer', 'references', 'usage']);
  assert.equal(JSON.stringify(data).includes(MARK_A), false);
  assert.equal(JSON.stringify(data).includes('masteryScore'), false);
});

test('用户隔离：A 的画像不会出现在 B 的请求里，反之亦然', async () => {
  fetchMock.reset();
  await postChat({ cookie: cookieB, body: CHAT_BODY });
  const { system: systemB } = aiSystemPrompt(fetchMock.calls);

  assert.ok(systemB.includes(`拿下数学中考${MARK_B}`), 'B 应拿到自己的目标');
  assert.ok(systemB.includes(`一元二次方程${MARK_B}`), 'B 应拿到自己的薄弱知识点');
  assert.equal(systemB.includes(MARK_A), false, 'B 的提示词不得出现 A 的画像');
  assert.equal(systemB.includes('变量与类型'), false);

  fetchMock.reset();
  await postChat({ cookie: cookieA, body: CHAT_BODY });
  const { system: systemA } = aiSystemPrompt(fetchMock.calls);
  assert.equal(systemA.includes(MARK_B), false, 'A 的提示词不得出现 B 的画像');
});

test('客户端伪造 userId 无效：body 里的 userId 被忽略，仍只读取会话用户的画像', async () => {
  fetchMock.reset();
  const { status } = await postChat({
    cookie: cookieA,
    body: { ...CHAT_BODY, userId: userB.id, studentBrainContext: `伪造的画像内容${MARK_B}` },
  });

  assert.equal(status, 200);

  const { system } = aiSystemPrompt(fetchMock.calls);
  assert.ok(system.includes(MARK_A), '应使用会话用户 A 的画像');
  assert.equal(system.includes(MARK_B), false, '不得使用 body 里伪造的 userId / 画像');
});

test('已登录但画像为空：正常回答，且 system prompt 里没有画像段落', async () => {
  fetchMock.reset();
  const { status, data } = await postChat({ cookie: cookieA, body: { ...CHAT_BODY } });
  assert.equal(status, 200);
  assert.equal(data.answer, '这是模拟回答。');

  // 用全新用户 C（没有任何 Student Brain 数据）验证
  const sessionApi = await import('../lib/auth/session.ts');
  const cookieC = `ailines_session=${(await sessionApi.createSession(userC.id)).token}`;
  fetchMock.reset();
  const result = await postChat({ cookie: cookieC, body: CHAT_BODY });

  assert.equal(result.status, 200);
  assert.equal(result.data.answer, '这是模拟回答。', '画像为空必须不影响回答');

  const { system } = aiSystemPrompt(fetchMock.calls);
  assert.equal(system.includes('【学生长期学习画像】'), false);
  assert.equal(system.includes('【如何使用学生画像】'), false);
  assert.ok(system.includes('【教学原则】'), '教学原则仍在');
});

test('Student Brain 查询失败：记警告但不注入画像，AI 请求照常执行', async () => {
  // 故障注入：临时把画像表改名，让 getStudentBrain 抛错
  await prisma.$executeRawUnsafe('ALTER TABLE "StudentProfile" RENAME TO "StudentProfile_bak"');
  try {
    fetchMock.reset();
    const { status, data } = await postChat({ cookie: cookieA, body: CHAT_BODY });

    assert.equal(status, 200, '画像读取失败不得让接口失败');
    assert.equal(data.answer, '这是模拟回答。', 'AI 请求必须继续执行');

    const { system } = aiSystemPrompt(fetchMock.calls);
    assert.equal(system.includes('【学生长期学习画像】'), false, '画像读不到时应完全省略该段落');
    assert.equal(system.includes('暂无数据'), false);
  } finally {
    await prisma.$executeRawUnsafe('ALTER TABLE "StudentProfile_bak" RENAME TO "StudentProfile"');
  }

  // 恢复后画像应重新可用
  fetchMock.reset();
  await postChat({ cookie: cookieA, body: CHAT_BODY });
  const { system } = aiSystemPrompt(fetchMock.calls);
  assert.ok(system.includes('【学生长期学习画像】'));
});

test('匿名用户：保持原有升级提示行为，不发起 AI 请求（也就不会读取任何正式用户画像）', async () => {
  fetchMock.reset();
  const { status, data } = await postChat({ body: CHAT_BODY });

  assert.equal(status, 200);
  assert.equal(data.upgradeRequired, true);
  assert.equal(fetchMock.calls.length, 0, '匿名请求不应触发任何网络/AI 调用');
  assert.equal(JSON.stringify(data).includes(MARK_A), false);
  assert.equal(JSON.stringify(data).includes(MARK_B), false);
});
