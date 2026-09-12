// AILINES AI — Student Brain v0.1 集成测试（真实 SQLite + 真实 Prisma migration）
//
// 每个测试进程使用独立的临时数据库：先跑 `prisma migrate deploy` 建表
// （顺带验证 migration 本身可执行），再直接用服务层读写。
//
// 覆盖：掌握度真实落库与 0-100 边界、重复 Memory 不重复插入、
//       getStudentBrain 数量限制、不同用户数据隔离、courseId 归属校验。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

register(new URL('./alias-loader.mjs', import.meta.url));

const ROOT = path.resolve(import.meta.dirname, '..');
const tempDir = mkdtempSync(path.join(tmpdir(), 'ailines-student-brain-'));
const logPath = path.join(tempDir, 'migrate.log');
const DATABASE_URL = `file:${path.join(tempDir, 'brain-test.db').split(path.sep).join('/')}`;

let prisma;
let api;
let limits;
let userA;
let userB;

before(async () => {
  process.env.DATABASE_URL = DATABASE_URL;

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
  api = await import('../lib/student-brain/index.ts');
  limits = api.STUDENT_BRAIN_LIMITS;

  userA = await prisma.user.create({ data: { email: 'brain-a@example.com', passwordHash: 'test-hash' }, select: { id: true } });
  userB = await prisma.user.create({ data: { email: 'brain-b@example.com', passwordHash: 'test-hash' }, select: { id: true } });
});

after(async () => {
  if (prisma) await prisma.$disconnect();
  rmSync(tempDir, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// 掌握度
// ---------------------------------------------------------------------------

test('答对：掌握度提高，曝光次数与正确次数累加，并落库', async () => {
  const first = await api.updateKnowledgeMastery({
    userId: userA.id,
    knowledgePoint: { subject: 'Python', name: '变量' },
    result: 'correct',
  });

  assert.equal(first.created, true);
  assert.ok(first.mastery.masteryScore > 0);
  assert.equal(first.mastery.exposureCount, 1);
  assert.equal(first.mastery.correctCount, 1);
  assert.equal(first.mastery.incorrectCount, 0);
  assert.ok(first.mastery.lastStudiedAt, 'lastStudiedAt 应被写入');

  const second = await api.updateKnowledgeMastery({
    userId: userA.id,
    knowledgePoint: { subject: 'Python', name: '变量' },
    result: 'correct',
  });

  assert.equal(second.created, false);
  assert.equal(second.mastery.exposureCount, 2);
  assert.equal(second.mastery.correctCount, 2);
  assert.ok(second.mastery.masteryScore > first.mastery.masteryScore, '第二次答对分数应继续上升');

  const persisted = await prisma.knowledgeMastery.findFirst({
    where: { userId: userA.id, knowledgePoint: { name: '变量' } },
  });
  assert.equal(persisted.masteryScore, second.mastery.masteryScore);
  assert.equal(persisted.exposureCount, 2);
});

test('答错：掌握度下降，错误次数累加', async () => {
  for (let i = 0; i < 4; i += 1) {
    await api.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: 'Python', name: '函数' }, result: 'correct' });
  }

  const beforeMiss = await api.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: 'Python', name: '函数' }, result: 'correct' });
  const afterMiss = await api.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: 'Python', name: '函数' }, result: 'incorrect' });

  assert.ok(afterMiss.mastery.masteryScore < beforeMiss.mastery.masteryScore, '答错后掌握度应下降');
  assert.ok(afterMiss.delta < 0);
  assert.equal(afterMiss.mastery.incorrectCount, 1);
  assert.equal(afterMiss.mastery.exposureCount, beforeMiss.mastery.exposureCount + 1);
});

test('连续答错：masteryScore 不会小于 0', async () => {
  let last;
  for (let i = 0; i < 20; i += 1) {
    last = await api.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: '数学', name: '一元二次方程' }, result: 'incorrect' });
    assert.ok(last.mastery.masteryScore >= 0);
  }

  assert.equal(last.mastery.masteryScore, 0);
  assert.equal(last.mastery.incorrectCount, 20);
});

test('连续答对：masteryScore 不会大于 100', async () => {
  let last;
  for (let i = 0; i < 20; i += 1) {
    last = await api.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: '英语', name: '阅读理解' }, result: 'correct', confidence: 1 });
    assert.ok(last.mastery.masteryScore <= 100);
  }

  assert.equal(last.mastery.masteryScore, 100);
  assert.equal(last.mastery.correctCount, 20);
  assert.equal(last.mastery.masteryLevel, 'mastered');
});

test('同样的知识点只存在一条掌握度记录', async () => {
  await api.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: 'Python', name: '变量' }, result: 'correct' });
  await api.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: 'Python', name: '变量' }, result: 'incorrect' });

  const rows = await prisma.knowledgeMastery.count({ where: { userId: userA.id, knowledgePoint: { name: '变量' } } });
  assert.equal(rows, 1);
});

// ---------------------------------------------------------------------------
// 长期记忆
// ---------------------------------------------------------------------------

test('重复的 Memory 不会无限插入，只会合并重要度', async () => {
  const first = await api.addStudentMemory({
    userId: userA.id,
    content: '用户理解抽象概念时更适合使用现实案例。',
    type: 'preference',
    importance: 6,
    source: 'learning-chat',
  });
  assert.equal(first.created, true);
  assert.equal(first.memory.type, 'preference');

  // 仅标点 / 大小写 / 空白差异 → 视为同一条记忆
  const second = await api.addStudentMemory({ userId: userA.id, content: '用户理解抽象概念时更适合使用现实案例', importance: 8 });
  assert.equal(second.created, false);
  assert.equal(second.duplicate, true);
  assert.equal(second.importanceUpgraded, true);
  assert.equal(second.memory.importance, 8);

  const third = await api.addStudentMemory({ userId: userA.id, content: '  用户理解抽象概念时更适合使用现实案例！ ', importance: 3 });
  assert.equal(third.created, false);
  assert.equal(third.memory.importance, 8, '重要度只升不降');

  assert.equal(await prisma.studentMemory.count({ where: { userId: userA.id } }), 1);
});

// ---------------------------------------------------------------------------
// 档案
// ---------------------------------------------------------------------------

test('更新档案：只覆盖显式传入的字段，传 null 才清空', async () => {
  const created = await api.updateStudentProfile(userA.id, {
    currentGoal: '学会 Python Web 开发',
    preferredExplanationStyle: '多用现实案例',
    dailyStudyMinutes: 45,
  });
  assert.equal(created.currentGoal, '学会 Python Web 开发');
  assert.equal(created.dailyStudyMinutes, 45);

  const updated = await api.updateStudentProfile(userA.id, { currentFocus: 'Flask' });
  assert.equal(updated.currentFocus, 'Flask');
  assert.equal(updated.currentGoal, '学会 Python Web 开发', '未传入的字段不应被清空');
  assert.equal(updated.dailyStudyMinutes, 45);

  const cleared = await api.updateStudentProfile(userA.id, { currentFocus: null });
  assert.equal(cleared.currentFocus, null);
  assert.equal(cleared.currentGoal, '学会 Python Web 开发');

  const brain = await api.getStudentBrain(userA.id);
  assert.equal(brain.profile.currentGoal, '学会 Python Web 开发');
  assert.equal(brain.profile.preferredExplanationStyle, '多用现实案例');
});

// ---------------------------------------------------------------------------
// 错题
// ---------------------------------------------------------------------------

test('错题：courseId 不属于该用户时会被忽略，knowledgePoint 会自动识别', async () => {
  const course = await prisma.course.create({
    data: { userId: userA.id, goal: '学习 Python', mode: 'deep', title: 'A 的课程' },
    select: { id: true },
  });

  const ownMistake = await api.recordMistake({ userId: userA.id, question: '属于自己课程的错题', courseId: course.id });
  assert.equal(ownMistake.courseId, course.id);

  const foreignMistake = await api.recordMistake({ userId: userB.id, question: '试图挂到别人课程上的错题', courseId: course.id });
  assert.equal(foreignMistake.courseId, null, '不能把错题挂到别人的课程上');

  const linked = await api.recordMistake({
    userId: userA.id,
    question: 'x 的值是多少？',
    knowledgePoint: { subject: 'Python', name: '变量' },
    mistakeType: '概念混淆',
  });
  assert.ok(linked.knowledgePointId);

  const knowledgePoint = await prisma.knowledgePoint.findUnique({ where: { id: linked.knowledgePointId } });
  assert.equal(knowledgePoint.subject, 'Python');
  assert.equal(knowledgePoint.name, '变量');
  assert.equal(linked.mistakeType, '概念混淆');
});

// ---------------------------------------------------------------------------
// 统一入口
// ---------------------------------------------------------------------------

test('getStudentBrain：真实数据下各类返回量仍受上限约束', async () => {
  for (let i = 0; i < 30; i += 1) {
    await api.addStudentMemory({ userId: userB.id, content: `记忆内容 ${i}`, importance: (i % 10) + 1 });
  }
  for (let i = 0; i < 25; i += 1) {
    await api.updateKnowledgeMastery({
      userId: userB.id,
      knowledgePoint: { subject: '英语', name: `定语从句 ${i}` },
      result: i % 2 === 0 ? 'correct' : 'incorrect',
    });
  }
  for (let i = 0; i < 15; i += 1) {
    await api.recordMistake({ userId: userB.id, question: `错题 ${i}`, subject: '英语' });
  }

  const brain = await api.getStudentBrain(userB.id);

  assert.equal(brain.memories.length, limits.memories);
  assert.equal(brain.knowledgeMastery.length, limits.knowledgeMastery);
  assert.equal(brain.recentMistakes.length, limits.recentMistakes);
  assert.ok(brain.strengths.length <= limits.strengths);
  assert.ok(brain.weaknesses.length <= limits.weaknesses);
  assert.equal(brain.stats.activeMemoryCount, 30);
  assert.equal(brain.stats.trackedKnowledgePointCount, 25);
  assert.equal(brain.limits.memories, limits.memories);
  assert.equal(brain.userId, userB.id);

  // 记忆按重要度降序
  const importance = brain.memories.map((item) => item.importance);
  assert.deepEqual(importance, [...importance].sort((left, right) => right - left));
});

test('getStudentBrain：不同用户的数据完全隔离', async () => {
  const brainA = await api.getStudentBrain(userA.id);
  const brainB = await api.getStudentBrain(userB.id);

  const namesA = brainA.knowledgeMastery.map((item) => item.name);
  const namesB = brainB.knowledgeMastery.map((item) => item.name);

  assert.ok(namesA.includes('变量'));
  assert.ok(!namesA.some((name) => name.startsWith('定语从句')));
  assert.ok(namesB.every((name) => name.startsWith('定语从句')));

  assert.ok(brainA.memories.every((item) => item.content.includes('现实案例')));
  assert.ok(brainB.memories.every((item) => item.content.startsWith('记忆内容')));
  assert.equal(brainA.memories.some((item) => item.content.startsWith('记忆内容')), false);

  // 数据库层面也不会串：B 没有 A 的知识点掌握记录
  const crossUserRows = await prisma.knowledgeMastery.count({
    where: { userId: userB.id, knowledgePoint: { name: '变量' } },
  });
  assert.equal(crossUserRows, 0);

  // A 的错题不会出现在 B 的档案里
  const mistakeOwners = await prisma.mistakeRecord.findMany({ where: { id: { in: brainB.recentMistakes.map((item) => item.id) } }, select: { userId: true } });
  assert.ok(mistakeOwners.every((row) => row.userId === userB.id));
});

test('getStudentBrainPromptContext：没有任何数据的用户返回空上下文', async () => {
  const fresh = await prisma.user.create({ data: { email: 'brain-fresh@example.com', passwordHash: 'test-hash' }, select: { id: true } });

  const context = await api.getStudentBrainPromptContext(fresh.id);
  assert.equal(context, '');

  const brain = await api.getStudentBrain(fresh.id);
  assert.equal(brain.profile, null);
  assert.deepEqual(brain.memories, []);
  assert.deepEqual(brain.knowledgeMastery, []);
  assert.deepEqual(brain.recentMistakes, []);
});

test('getStudentBrainPromptContext：有数据时把学生信息注入成受控文本', async () => {
  const context = await api.getStudentBrainPromptContext(userA.id);

  assert.ok(context.includes('【学生长期学习档案 Student Brain】'));
  assert.ok(context.includes('学会 Python Web 开发'));
  assert.ok(context.includes('多用现实案例'));
  assert.ok(context.includes('现实案例'));
  assert.ok(context.split('\n').length < 60, '上下文行数应受控');
});

// ---------------------------------------------------------------------------
// 入参校验
// ---------------------------------------------------------------------------

test('非法入参被拒绝，且不会写入任何数据', async () => {
  await assert.rejects(() => api.getStudentBrain(''), /缺少用户身份/);

  await assert.rejects(
    () => api.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: 'Python', name: '变量' }, result: 'maybe' }),
    /correct 或 incorrect/,
  );

  await assert.rejects(
    () => api.updateKnowledgeMastery({ userId: userA.id, knowledgePoint: { subject: '', name: '变量' }, result: 'correct' }),
    /学科/,
  );

  await assert.rejects(() => api.addStudentMemory({ userId: userA.id, content: '   ' }), /记忆内容不能为空/);
  await assert.rejects(() => api.addStudentMemory({ userId: userA.id, content: 'ok', type: 'not-a-type' }), /记忆类型不合法/);
  await assert.rejects(() => api.recordMistake({ userId: userA.id, question: '' }), /题干不能为空/);
  await assert.rejects(() => api.updateStudentProfile(userA.id, { dailyStudyMinutes: 99999 }), /每日学习时长/);

  assert.equal(await prisma.studentMemory.count({ where: { userId: userA.id } }), 1, '校验失败不应产生新记忆');
});
