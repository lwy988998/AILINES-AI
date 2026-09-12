// AILINES AI — Student Brain v0.1 纯逻辑测试（零数据库依赖）
// 覆盖：掌握度 0-100 边界、正确上升 / 错误下降、增幅递减、
//       confidence 收敛区间、记忆内容去重归一化、
//       getStudentBrain 快照的数量限制与排序、AI prompt 上下文有界。
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./alias-loader.mjs', import.meta.url));

const { nextMasteryScore, masteryLevelOf, DEFAULT_JUDGEMENT_CONFIDENCE } = await import('../lib/student-brain/masteryScore.ts');
const { toMemoryContentKey, isDuplicateMemoryContent, sanitizeMemoryContent } = await import('../lib/student-brain/memoryContent.ts');
const { buildStudentBrainSnapshot, buildStudentBrainPromptContext, toStudentBrainMastery } = await import('../lib/student-brain/context.ts');
const { STUDENT_BRAIN_LIMITS } = await import('../lib/student-brain/limits.ts');

const DAY = 24 * 60 * 60 * 1000;
const BASE_TIME = new Date('2026-01-01T00:00:00.000Z').getTime();

function score(input) {
  return nextMasteryScore({ confidence: 0.6, judgementConfidence: DEFAULT_JUDGEMENT_CONFIDENCE, ...input });
}

function masteryRow(index, masteryScoreValue, { subject = 'Python', exposures = 3 } = {}) {
  const studiedAt = new Date(BASE_TIME + index * DAY);
  return {
    masteryScore: masteryScoreValue,
    confidence: 0.5,
    exposureCount: exposures,
    correctCount: exposures,
    incorrectCount: 0,
    lastStudiedAt: studiedAt,
    lastEvaluatedAt: studiedAt,
    updatedAt: studiedAt,
    knowledgePoint: { id: `kp-${subject}-${index}`, subject, name: `知识点 ${index}`, description: null },
  };
}

function memoryRow(index, importance) {
  const at = new Date(BASE_TIME + index * DAY);
  return {
    id: `mem-${index}`,
    userId: 'user-1',
    type: 'observation',
    content: `记忆 ${index}`,
    importance,
    confidence: 0.6,
    source: null,
    sourceId: null,
    active: true,
    createdAt: at,
    updatedAt: at,
  };
}

function mistakeRow(index) {
  const at = new Date(BASE_TIME + index * DAY);
  return {
    id: `mistake-${index}`,
    courseId: null,
    subject: 'Python',
    knowledgePointId: null,
    question: `题目 ${index}`,
    userAnswer: 'A',
    correctAnswer: 'B',
    analysis: null,
    mistakeType: '概念混淆',
    resolved: false,
    createdAt: at,
  };
}

// ---------------------------------------------------------------------------
// 掌握度算法
// ---------------------------------------------------------------------------

test('错误结果不会让 masteryScore 小于 0（连续 50 次答错）', () => {
  let current = 0;
  for (let i = 0; i < 50; i += 1) {
    const update = score({ masteryScore: current, result: 'incorrect' });
    assert.ok(update.masteryScore >= 0, `第 ${i + 1} 次答错后分数变为 ${update.masteryScore}`);
    current = update.masteryScore;
  }
  assert.equal(current, 0);
});

test('正确结果不会让 masteryScore 大于 100（连续 60 次答对）', () => {
  let current = 0;
  for (let i = 0; i < 60; i += 1) {
    const update = score({ masteryScore: current, result: 'correct' });
    assert.ok(update.masteryScore <= 100, `第 ${i + 1} 次答对后分数变为 ${update.masteryScore}`);
    current = update.masteryScore;
  }
  assert.equal(current, 100);
});

test('越界输入会被夹回 0-100：负数从 0 起算，超 100 从 100 起算', () => {
  assert.equal(score({ masteryScore: -500, result: 'correct' }).masteryScore, 16);
  assert.equal(score({ masteryScore: 500, result: 'correct' }).masteryScore, 100);
  assert.equal(score({ masteryScore: 999, result: 'incorrect' }).masteryScore, 90);
});

test('正确结果提高掌握度，错误结果降低掌握度', () => {
  const up = score({ masteryScore: 40, result: 'correct' });
  assert.ok(up.masteryScore > 40, `答对后应提高：${up.masteryScore}`);
  assert.ok(up.delta > 0);

  const down = score({ masteryScore: 40, result: 'incorrect' });
  assert.ok(down.masteryScore < 40, `答错后应降低：${down.masteryScore}`);
  assert.ok(down.delta < 0);
  assert.equal(down.masteryScore, 40 + down.delta);
});

test('连续答对时增幅递减（趋近满分时加得越来越少）', () => {
  const deltas = [];
  let current = 0;
  for (let i = 0; i < 6; i += 1) {
    const update = score({ masteryScore: current, result: 'correct' });
    deltas.push(update.delta);
    current = update.masteryScore;
  }

  assert.deepEqual(deltas, [16, 13, 11, 10, 8, 7]);
  for (let i = 1; i < deltas.length; i += 1) {
    assert.ok(deltas[i] <= deltas[i - 1], `第 ${i + 1} 次增幅 ${deltas[i]} 应不大于上一次 ${deltas[i - 1]}`);
  }
});

test('判定可信度越高，分数变化幅度越大；永远至少变化 1 分或触顶/触底', () => {
  const low = score({ masteryScore: 50, result: 'correct', judgementConfidence: 0 });
  const high = score({ masteryScore: 50, result: 'correct', judgementConfidence: 1 });
  assert.ok(high.delta > low.delta);

  // 已经满分时答对：保持 100，不会溢出
  assert.equal(score({ masteryScore: 100, result: 'correct' }).masteryScore, 100);
  // 已经 0 分时答错：保持 0，不会为负
  assert.equal(score({ masteryScore: 0, result: 'incorrect' }).masteryScore, 0);
});

test('confidence 始终保持在 0-1，并随结果向 0 / 1 收敛', () => {
  const firstCorrect = score({ masteryScore: 0, confidence: 0, result: 'correct' });
  assert.equal(Number(firstCorrect.confidence.toFixed(4)), 0.2);

  const secondCorrect = score({ masteryScore: firstCorrect.masteryScore, confidence: firstCorrect.confidence, result: 'correct' });
  assert.ok(secondCorrect.confidence > firstCorrect.confidence);

  const afterWrong = score({ masteryScore: 80, confidence: 1, result: 'incorrect' });
  assert.equal(Number(afterWrong.confidence.toFixed(4)), 0.8);

  let confidence = 0.5;
  for (let i = 0; i < 40; i += 1) {
    confidence = score({ masteryScore: 50, confidence, result: i % 3 === 0 ? 'incorrect' : 'correct' }).confidence;
    assert.ok(confidence >= 0 && confidence <= 1, `confidence 越界：${confidence}`);
  }
});

test('掌握度分级与 0-20 / 21-40 / 41-60 / 61-80 / 81-100 分档一致', () => {
  assert.equal(masteryLevelOf(0, 0), 'unknown');
  assert.equal(masteryLevelOf(0, 1), 'almost_none');
  assert.equal(masteryLevelOf(20, 1), 'almost_none');
  assert.equal(masteryLevelOf(21, 1), 'weak');
  assert.equal(masteryLevelOf(40, 1), 'weak');
  assert.equal(masteryLevelOf(41, 1), 'average');
  assert.equal(masteryLevelOf(60, 1), 'average');
  assert.equal(masteryLevelOf(61, 1), 'proficient');
  assert.equal(masteryLevelOf(80, 1), 'proficient');
  assert.equal(masteryLevelOf(81, 1), 'mastered');
  assert.equal(masteryLevelOf(100, 1), 'mastered');
});

// ---------------------------------------------------------------------------
// 记忆去重
// ---------------------------------------------------------------------------

test('记忆内容指纹：忽略首尾空白、连续空白、大小写与结尾标点', () => {
  assert.equal(toMemoryContentKey('  用户适合用现实案例。 '), toMemoryContentKey('用户适合用现实案例'));
  assert.equal(toMemoryContentKey('Prefers  concrete   EXAMPLES!'), toMemoryContentKey('prefers concrete examples'));
  assert.equal(toMemoryContentKey('第一行\n第二行'), toMemoryContentKey('第一行 第二行'));
});

test('完全一致 / 高度一致的记忆会被判定为重复，语义不同的不会', () => {
  assert.equal(isDuplicateMemoryContent('用户经常混淆 Promise 和 async/await。', '用户经常混淆 Promise 和 async/await'), true);
  assert.equal(isDuplicateMemoryContent('用户目前正在学习 Python Web 开发', ' 用户目前正在学习 Python Web 开发。 '), true);
  assert.equal(isDuplicateMemoryContent('用户目前正在学习 Python', '用户目前正在学习 Python Web 开发'), false);
  assert.equal(isDuplicateMemoryContent('', ''), false);
});

test('记忆入库前会被裁剪到长度上限', () => {
  const long = 'a'.repeat(2000);
  assert.equal(sanitizeMemoryContent(long).length, 500);
});

// ---------------------------------------------------------------------------
// 快照构建
// ---------------------------------------------------------------------------

test('buildStudentBrainSnapshot：各类数据都不超过 STUDENT_BRAIN_LIMITS', () => {
  const brain = buildStudentBrainSnapshot({
    userId: 'user-1',
    profile: null,
    memories: Array.from({ length: 50 }, (_, i) => memoryRow(i, (i % 10) + 1)),
    recentMastery: Array.from({ length: 50 }, (_, i) => masteryRow(i, 30)),
    strengths: Array.from({ length: 50 }, (_, i) => masteryRow(i, 90)),
    weaknesses: Array.from({ length: 50 }, (_, i) => masteryRow(i, 10)),
    mistakes: Array.from({ length: 50 }, (_, i) => mistakeRow(i)),
    stats: { trackedKnowledgePointCount: 50, activeMemoryCount: 50, unresolvedMistakeCount: 50 },
  });

  assert.equal(brain.memories.length, STUDENT_BRAIN_LIMITS.memories);
  assert.equal(brain.strengths.length, STUDENT_BRAIN_LIMITS.strengths);
  assert.equal(brain.weaknesses.length, STUDENT_BRAIN_LIMITS.weaknesses);
  assert.equal(brain.knowledgeMastery.length, STUDENT_BRAIN_LIMITS.knowledgeMastery);
  assert.equal(brain.recentMistakes.length, STUDENT_BRAIN_LIMITS.recentMistakes);
});

test('buildStudentBrainSnapshot：记忆按重要度降序、薄弱项按掌握度升序、错题按时间倒序', () => {
  const brain = buildStudentBrainSnapshot({
    userId: 'user-1',
    profile: null,
    memories: [memoryRow(1, 3), memoryRow(2, 10), memoryRow(3, 7)],
    recentMastery: [masteryRow(1, 50), masteryRow(2, 20)],
    strengths: [masteryRow(1, 70), masteryRow(2, 95)],
    weaknesses: [masteryRow(1, 35), masteryRow(2, 5)],
    mistakes: [mistakeRow(1), mistakeRow(2)],
    stats: { trackedKnowledgePointCount: 4, activeMemoryCount: 3, unresolvedMistakeCount: 2 },
  });

  assert.deepEqual(brain.memories.map((item) => item.importance), [10, 7, 3]);
  assert.deepEqual(brain.weaknesses.map((item) => item.masteryScore), [5, 35]);
  assert.deepEqual(brain.strengths.map((item) => item.masteryScore), [95, 70]);
  assert.deepEqual(brain.recentMistakes.map((item) => item.id), ['mistake-2', 'mistake-1']);
});

test('buildStudentBrainSnapshot：无曝光记录的薄弱项 / 未达标的优势项不会混入', () => {
  const brain = buildStudentBrainSnapshot({
    userId: 'user-1',
    profile: null,
    memories: [],
    recentMastery: [],
    strengths: [masteryRow(1, 59), masteryRow(2, 60)],
    weaknesses: [masteryRow(1, 0, { exposures: 0 }), masteryRow(2, 10), masteryRow(3, 80)],
    mistakes: [],
    stats: { trackedKnowledgePointCount: 0, activeMemoryCount: 0, unresolvedMistakeCount: 0 },
  });

  assert.deepEqual(brain.strengths.map((item) => item.masteryScore), [60]);
  assert.deepEqual(brain.weaknesses.map((item) => item.masteryScore), [10]);
});

test('buildStudentBrainSnapshot：未激活的记忆不会出现在结果中', () => {
  const inactive = { ...memoryRow(1, 10), active: false };
  const brain = buildStudentBrainSnapshot({
    userId: 'user-1',
    profile: null,
    memories: [inactive, memoryRow(2, 4)],
    recentMastery: [],
    strengths: [],
    weaknesses: [],
    mistakes: [],
    stats: { trackedKnowledgePointCount: 0, activeMemoryCount: 1, unresolvedMistakeCount: 0 },
  });

  assert.deepEqual(brain.memories.map((item) => item.id), ['mem-2']);
});

test('toStudentBrainMastery：正确率与分级标签可读', () => {
  const summary = toStudentBrainMastery({
    ...masteryRow(1, 72),
    exposureCount: 8,
    correctCount: 6,
    incorrectCount: 2,
  });

  assert.equal(summary.accuracy, 0.75);
  assert.equal(summary.masteryLevel, 'proficient');
  assert.equal(summary.masteryLevelLabel, '较熟练');
});

// ---------------------------------------------------------------------------
// AI 上下文
// ---------------------------------------------------------------------------

test('空档案不产生 prompt 上下文', () => {
  const brain = buildStudentBrainSnapshot({
    userId: 'user-1',
    profile: null,
    memories: [],
    recentMastery: [],
    strengths: [],
    weaknesses: [],
    mistakes: [],
    stats: { trackedKnowledgePointCount: 0, activeMemoryCount: 0, unresolvedMistakeCount: 0 },
  });

  assert.equal(buildStudentBrainPromptContext(brain), '');
});

test('prompt 上下文只包含受控数量的条目', () => {
  const brain = buildStudentBrainSnapshot({
    userId: 'user-1',
    profile: {
      id: 'p1',
      userId: 'user-1',
      currentGoal: '学会 Python Web 开发',
      currentFocus: 'Flask',
      educationLevel: '本科',
      learningStyle: null,
      preferredExplanationStyle: '多用现实案例',
      preferredDifficulty: '进阶',
      dailyStudyMinutes: 60,
      profileSummary: null,
      createdAt: new Date(BASE_TIME),
      updatedAt: new Date(BASE_TIME),
    },
    memories: Array.from({ length: 40 }, (_, i) => memoryRow(i, (i % 10) + 1)),
    recentMastery: Array.from({ length: 40 }, (_, i) => masteryRow(i, 50)),
    strengths: Array.from({ length: 40 }, (_, i) => masteryRow(i, 90)),
    weaknesses: Array.from({ length: 40 }, (_, i) => masteryRow(i, 10)),
    mistakes: Array.from({ length: 40 }, (_, i) => mistakeRow(i)),
    stats: { trackedKnowledgePointCount: 40, activeMemoryCount: 40, unresolvedMistakeCount: 40 },
  });

  const context = buildStudentBrainPromptContext(brain);
  const bulletCount = context.split('\n').filter((line) => line.startsWith('- ')).length;
  // 档案区固定有 6 行（目标 / 重点 / 阶段 / 讲解方式 / 学习风格 / 难度 / 每日时长中的 6 项）
  const profileBullets = 6;
  const expectedMax = STUDENT_BRAIN_LIMITS.contextMemories
    + STUDENT_BRAIN_LIMITS.contextStrengths
    + STUDENT_BRAIN_LIMITS.contextWeaknesses
    + STUDENT_BRAIN_LIMITS.contextRecentKnowledge
    + STUDENT_BRAIN_LIMITS.contextMistakes
    + profileBullets;

  assert.ok(context.includes('【学生长期学习档案 Student Brain】'));
  assert.ok(context.includes('学会 Python Web 开发'));
  assert.ok(context.includes('多用现实案例'));
  assert.ok(context.includes('每日可用学习时间：约 60 分钟'));
  assert.ok(bulletCount <= expectedMax, `上下文条目数 ${bulletCount} 超出上限 ${expectedMax}`);
  assert.ok(bulletCount > 0);
});
