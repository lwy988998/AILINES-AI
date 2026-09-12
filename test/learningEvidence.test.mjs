// AILINES AI — Student Brain 自动学习回流 v0.1 服务层测试（真实 SQLite）
//
// 覆盖：掌握度变化方向与计数、错题生成与否、幂等（重复 + 并发）、
//       学科归一化、用户隔离、StudentMemory 不被自动写入、
//       以及「证据 → Student Brain → AI Tutor context」闭环。
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { spawnSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

register(new URL('./alias-loader.mjs', import.meta.url));

const ROOT = path.resolve(import.meta.dirname, '..');
const tempDir = mkdtempSync(path.join(tmpdir(), 'ailines-evidence-'));
const logPath = path.join(tempDir, 'migrate.log');
const DATABASE_URL = `file:${path.join(tempDir, 'evidence.db').split(path.sep).join('/')}`;

let prisma;
let brain;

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
  brain = await import('../lib/student-brain/index.ts');
});

after(async () => {
  if (prisma) await prisma.$disconnect();
  rmSync(tempDir, { recursive: true, force: true });
});

let userSeq = 0;
async function createUser(label) {
  userSeq += 1;
  return prisma.user.create({
    data: { email: `evidence-${label}-${userSeq}@example.com`, passwordHash: 'x', membershipTier: 'pro' },
    select: { id: true },
  });
}

function evidence(overrides = {}) {
  return {
    userId: 'missing',
    source: 'quiz',
    sourceId: `evt-${Math.random().toString(36).slice(2, 10)}`,
    result: 'correct',
    subject: '学习 Python Web 开发',
    knowledgePointName: 'async/await',
    question: 'await 之后的代码什么时候执行？',
    ...overrides,
  };
}

async function masteryOf(userId, name) {
  return prisma.knowledgeMastery.findFirst({
    where: { userId, knowledgePoint: { name } },
    select: { masteryScore: true, exposureCount: true, correctCount: true, incorrectCount: true },
  });
}

// ---------------------------------------------------------------------------
// 掌握度
// ---------------------------------------------------------------------------

test('正确证据：masteryScore 上升，exposureCount 与 correctCount 各 +1', async () => {
  const user = await createUser('correct');
  const outcome = await brain.processLearningEvidence(evidence({ userId: user.id }));

  assert.equal(outcome.processed, true);
  assert.equal(outcome.duplicate, false);
  assert.equal(outcome.delta > 0, true, `答对应加分，实际 delta=${outcome.delta}`);

  const mastery = await masteryOf(user.id, 'async/await');
  assert.equal(mastery.masteryScore, outcome.masteryScore);
  assert.ok(mastery.masteryScore > 0);
  assert.equal(mastery.exposureCount, 1);
  assert.equal(mastery.correctCount, 1);
  assert.equal(mastery.incorrectCount, 0);
});

test('错误证据：masteryScore 下降，exposureCount 与 incorrectCount 各 +1', async () => {
  const user = await createUser('incorrect');

  // 先把掌握度抬起来，否则 0 分无法再降
  for (let i = 0; i < 4; i += 1) {
    await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: `warm-${i}` }));
  }
  const before = await masteryOf(user.id, 'async/await');
  assert.ok(before.masteryScore > 0);

  const outcome = await brain.processLearningEvidence(evidence({ userId: user.id, result: 'incorrect', sourceId: 'miss-1' }));
  assert.equal(outcome.delta < 0, true, `答错应扣分，实际 delta=${outcome.delta}`);

  const after = await masteryOf(user.id, 'async/await');
  assert.ok(after.masteryScore < before.masteryScore, `应下降：${before.masteryScore} → ${after.masteryScore}`);
  assert.equal(after.exposureCount, before.exposureCount + 1);
  assert.equal(after.incorrectCount, 1);
  assert.equal(after.correctCount, before.correctCount);
});

// ---------------------------------------------------------------------------
// 错题
// ---------------------------------------------------------------------------

test('答错 → 创建 MistakeRecord；答对 → 不创建', async () => {
  const user = await createUser('mistake');

  await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: 'ok-1' }));
  assert.equal(await prisma.mistakeRecord.count({ where: { userId: user.id } }), 0, '答对不应产生错题');

  await brain.processLearningEvidence(evidence({
    userId: user.id,
    sourceId: 'bad-1',
    result: 'incorrect',
    question: 'async 函数的执行顺序是怎样的？',
    userAnswer: 'A. 顺序执行',
    correctAnswer: 'B. 挂起并让出控制权',
    mistakeType: '执行顺序混淆',
  }));

  const mistakes = await prisma.mistakeRecord.findMany({ where: { userId: user.id } });
  assert.equal(mistakes.length, 1, '答错应产生 1 条错题');
  assert.equal(mistakes[0].subject, 'Python web');
  assert.equal(mistakes[0].knowledgePointId === null, false, '错题应关联知识点');
  assert.ok(mistakes[0].question.includes('async'));
  assert.equal(mistakes[0].userAnswer, 'A. 顺序执行');
  assert.equal(mistakes[0].correctAnswer, 'B. 挂起并让出控制权');
  assert.equal(mistakes[0].mistakeType, '执行顺序混淆');
});

// ---------------------------------------------------------------------------
// 幂等
// ---------------------------------------------------------------------------

test('幂等：同一个 sourceId 连续提交 2 次，mastery 只更新 1 次、错题只 1 条', async () => {
  const user = await createUser('idempotent');
  const payload = evidence({ userId: user.id, sourceId: 'same-event', result: 'incorrect' });

  const first = await brain.processLearningEvidence(payload);
  assert.equal(first.processed, true);
  assert.equal(first.duplicate, false);

  const second = await brain.processLearningEvidence(payload);
  assert.equal(second.processed, false, '第二次不应再计入');
  assert.equal(second.duplicate, true);
  assert.equal(second.delta, 0);

  const mastery = await masteryOf(user.id, 'async/await');
  assert.equal(mastery.exposureCount, 1, '只应计入一次曝光');
  assert.equal(mastery.incorrectCount, 1);
  assert.equal(await prisma.mistakeRecord.count({ where: { userId: user.id } }), 1, '错题只应 1 条');
  assert.equal(await prisma.studentBrainEvidence.count({ where: { userId: user.id } }), 1);
});

test('并发：同一个 sourceId 同时提交两次，也只处理一次', async () => {
  const user = await createUser('concurrent');
  const payload = evidence({ userId: user.id, sourceId: 'race-event', result: 'correct' });

  const results = await Promise.all([
    brain.processLearningEvidence(payload),
    brain.processLearningEvidence(payload),
  ]);

  const processedCount = results.filter((item) => item.processed).length;
  assert.equal(processedCount, 1, `并发下应只有一次真正计入，实际 ${processedCount}`);

  const mastery = await masteryOf(user.id, 'async/await');
  assert.equal(mastery.exposureCount, 1);
  assert.equal(mastery.correctCount, 1);
  assert.equal(await prisma.studentBrainEvidence.count({ where: { userId: user.id } }), 1);
});

test('不同 sourceId 会分别计入（幂等不会把正常学习挡掉）', async () => {
  const user = await createUser('distinct');

  await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: 'q0' }));
  await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: 'q1' }));
  await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: 'q2' }));

  const mastery = await masteryOf(user.id, 'async/await');
  assert.equal(mastery.exposureCount, 3);
  assert.equal(mastery.correctCount, 3);
});

// ---------------------------------------------------------------------------
// 学科归一化 / 隔离
// ---------------------------------------------------------------------------

test('学科归一化：大小写、空格、前后缀填充词不会分裂成多个学科', () => {
  const variants = ['学习 Python Web 开发', 'python web开发', 'PYTHON WEB 开发', 'Python Web 开发'];
  const normalized = variants.map((item) => brain.normalizeSubject(item));
  assert.equal(new Set(normalized).size, 1, `应归一为同一个学科，实际：${normalized.join(' | ')}`);

  assert.equal(brain.normalizeSubject('学习 Python'), 'Python');
  assert.equal(brain.normalizeSubject('python'), 'Python');
  assert.equal(brain.normalizeSubject('   '), '通用');
});

test('学科归一化落到数据库：不同写法的同一学科只产生 1 个知识点', async () => {
  const user = await createUser('subject');
  await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: 's1', subject: '学习 Python Web 开发' }));
  await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: 's2', subject: 'python web开发' }));

  const points = await prisma.knowledgePoint.findMany({ where: { name: 'async/await' } });
  assert.equal(points.length, 1, '同一学科 + 同一知识点只应有 1 条');
  assert.equal(points[0].subject, 'Python web');

  const rows = await prisma.knowledgeMastery.count({ where: { userId: user.id } });
  assert.equal(rows, 1);
});

test('用户隔离：A 的学习证据完全不影响 B 的 Student Brain', async () => {
  const userA = await createUser('iso-a');
  const userB = await createUser('iso-b');

  await brain.processLearningEvidence(evidence({ userId: userA.id, sourceId: 'a-1', result: 'incorrect' }));

  const masteryB = await prisma.knowledgeMastery.count({ where: { userId: userB.id } });
  assert.equal(masteryB, 0, 'B 不应有任何 mastery 记录');
  assert.equal(await prisma.mistakeRecord.count({ where: { userId: userB.id } }), 0);
  assert.equal(await prisma.studentBrainEvidence.count({ where: { userId: userB.id } }), 0);

  const masteryA = await prisma.knowledgeMastery.count({ where: { userId: userA.id } });
  assert.equal(masteryA, 1, 'A 自己应有记录');
});

// ---------------------------------------------------------------------------
// 边界：不越界
// ---------------------------------------------------------------------------

test('本轮不自动写入 StudentMemory（一次答错不等于长期弱项）', async () => {
  const user = await createUser('memory');
  await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: 'm1', result: 'incorrect' }));
  await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: 'm2', result: 'incorrect' }));

  const memories = await prisma.studentMemory.count({ where: { userId: user.id } });
  assert.equal(memories, 0, '自动回流不得生成长期记忆');
});

test('非法证据被拒绝：来源/结果/题干/知识点缺失', async () => {
  const user = await createUser('invalid');

  await assert.rejects(() => brain.processLearningEvidence(evidence({ userId: user.id, source: 'chat' })), /来源不合法/);
  await assert.rejects(() => brain.processLearningEvidence(evidence({ userId: user.id, result: 'maybe' })), /correct 或 incorrect/);
  await assert.rejects(() => brain.processLearningEvidence(evidence({ userId: user.id, knowledgePointName: '  ' })), /缺少知识点/);
  await assert.rejects(
    () => brain.processLearningEvidence(evidence({ userId: user.id, result: 'incorrect', question: '' })),
    /必须带题干/,
  );

  assert.equal(await prisma.studentBrainEvidence.count({ where: { userId: user.id } }), 0, '非法证据不应留下任何记录');
});

test('普通聊天类来源不被接受：只有 quiz/exercise/learning_card/assessment', () => {
  assert.equal(brain.isLearningEvidenceSource('quiz'), true);
  assert.equal(brain.isLearningEvidenceSource('learning_card'), true);
  assert.equal(brain.isLearningEvidenceSource('chat'), false);
  assert.equal(brain.isLearningEvidenceSource('browse'), false);
});

// ---------------------------------------------------------------------------
// 闭环：证据 → Student Brain → AI Tutor context
// ---------------------------------------------------------------------------

test('闭环：答错后 AI Tutor 读到的学生画像立刻反映新的薄弱点', async () => {
  const user = await createUser('loop');

  // 起点：对 async/await 连续答对，掌握度上来
  for (let i = 0; i < 3; i += 1) {
    await brain.processLearningEvidence(evidence({ userId: user.id, sourceId: `pre-${i}`, knowledgePointName: 'async/await' }));
  }

  const beforeMastery = await masteryOf(user.id, 'async/await');
  const beforeContext = await brain.getStudentBrainPromptContext(user.id);
  assert.ok(beforeContext.includes('async/await'), '画像应包含该知识点');

  // 学生答错同一知识点
  await brain.processLearningEvidence(evidence({
    userId: user.id,
    sourceId: 'loop-miss',
    result: 'incorrect',
    knowledgePointName: 'async/await',
    question: 'async 函数的执行顺序是怎样的？',
  }));

  const afterMastery = await masteryOf(user.id, 'async/await');
  assert.ok(afterMastery.masteryScore < beforeMastery.masteryScore, '掌握度应下降');

  // AI Tutor 下次读到的上下文应变化：知识点进入"待加强"，并带上最新掌握度
  const afterContext = await brain.getStudentBrainPromptContext(user.id);
  assert.notEqual(afterContext, beforeContext, '上下文应随学习结果变化');
  assert.ok(afterContext.includes('【待加强】'), '答错后应出现待加强段落');
  assert.ok(afterContext.includes('async/await'));
  assert.ok(afterContext.includes(`掌握度 ${afterMastery.masteryScore}`), '上下文应反映最新掌握度');

  // 错题也应进入画像的典型错误
  assert.ok(afterContext.includes('async 函数的执行顺序是怎样的？'), '画像应包含新的错题');

  const snapshot = await brain.getStudentBrain(user.id);
  assert.equal(snapshot.weaknesses.some((item) => item.name === 'async/await'), true);
  assert.equal(snapshot.recentMistakes.length, 1);
});
