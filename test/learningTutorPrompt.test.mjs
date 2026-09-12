// AILINES AI — AI Tutor 系统提示词构建测试（纯函数：无数据库、无网络）
// 覆盖：有画像 / 无画像 / 当前请求优先规则 / 画像使用规则 / 不泄露内部机制 / 长度上限。
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./alias-loader.mjs', import.meta.url));

const { buildLearningTutorSystemPrompt } = await import('../lib/ai/generateContextualLearningAnswer.ts');
const { buildStudentBrainPromptContext, buildStudentBrainSnapshot } = await import('../lib/student-brain/context.ts');
const { MAX_STUDENT_BRAIN_CONTEXT_LENGTH, STUDENT_BRAIN_LIMITS } = await import('../lib/student-brain/limits.ts');

const DAY = 24 * 60 * 60 * 1000;
const BASE_TIME = new Date('2026-02-01T00:00:00.000Z').getTime();

function memoryRow(index, content, importance = 8) {
  const at = new Date(BASE_TIME + index * DAY);
  return {
    id: `mem-${index}`,
    userId: 'user-a',
    type: 'weakness',
    content,
    importance,
    confidence: 0.7,
    source: null,
    sourceId: null,
    active: true,
    createdAt: at,
    updatedAt: at,
  };
}

function masteryRow(index, name, masteryScoreValue, { subject = 'Python', exposures = 4 } = {}) {
  const studiedAt = new Date(BASE_TIME + index * DAY);
  return {
    masteryScore: masteryScoreValue,
    confidence: 0.6,
    exposureCount: exposures,
    correctCount: exposures,
    incorrectCount: 0,
    lastStudiedAt: studiedAt,
    lastEvaluatedAt: studiedAt,
    updatedAt: studiedAt,
    knowledgePoint: { id: `kp-${index}`, subject, name, description: null },
  };
}

function mistakeRow(index, question) {
  const at = new Date(BASE_TIME + index * DAY);
  return {
    id: `mistake-${index}`,
    courseId: null,
    subject: 'Python',
    knowledgePointId: null,
    question,
    userAnswer: 'A',
    correctAnswer: 'B',
    analysis: null,
    mistakeType: '执行顺序混淆',
    resolved: false,
    createdAt: at,
  };
}

function makeBrain({ memories = [], strengths = [], weaknesses = [], mistakes = [], profile = null } = {}) {
  return buildStudentBrainSnapshot({
    userId: 'user-a',
    profile,
    memories,
    recentMastery: weaknesses,
    strengths,
    weaknesses,
    mistakes,
    stats: { trackedKnowledgePointCount: 0, activeMemoryCount: memories.length, unresolvedMistakeCount: mistakes.length },
  });
}

const PROFILE = {
  id: 'p1',
  userId: 'user-a',
  currentGoal: '掌握 Python 异步编程',
  currentFocus: 'async / await',
  educationLevel: '大学',
  learningStyle: null,
  preferredExplanationStyle: '先举现实案例，再解释原理',
  preferredDifficulty: '循序渐进',
  dailyStudyMinutes: 40,
  profileSummary: null,
  createdAt: new Date(BASE_TIME),
  updatedAt: new Date(BASE_TIME),
};

const RICH_BRAIN = makeBrain({
  profile: PROFILE,
  memories: [memoryRow(1, '用户容易混淆同步执行与异步执行的顺序')],
  strengths: [masteryRow(2, '基础语法', 78)],
  weaknesses: [masteryRow(1, 'async/await', 18)],
  mistakes: [mistakeRow(1, 'async 函数内部的执行顺序是怎样的？')],
});

const RICH_CONTEXT = buildStudentBrainPromptContext(RICH_BRAIN);

const BASE_INPUT = {
  pageType: 'learn',
  goal: '学习 Python Web 开发',
  phaseName: '第二部分',
  topic: '异步编程',
  contextTitle: 'async 与 await',
};

test('有学生画像时：系统提示词包含画像段落与画像使用规则', () => {
  const prompt = buildLearningTutorSystemPrompt({ ...BASE_INPUT, studentBrainContext: RICH_CONTEXT });

  assert.ok(prompt.includes('【学生长期学习画像】'), '应包含画像段落标题');
  assert.ok(prompt.includes('掌握 Python 异步编程'), '应包含学习目标');
  assert.ok(prompt.includes('先举现实案例，再解释原理'), '应包含讲解偏好');
  assert.ok(prompt.includes('async/await'), '应包含薄弱知识点');
  assert.ok(prompt.includes('基础语法'), '应包含优势知识点');
  assert.ok(prompt.includes('同步执行与异步执行的顺序'), '应包含长期记忆');
  assert.ok(prompt.includes('【如何使用学生画像】'), '应包含画像使用规则段落');
  assert.ok(prompt.includes('【教学原则】'), '应包含教学原则段落');
  assert.ok(prompt.includes('【当前课程上下文】'), '应包含课程上下文段落');
  assert.ok(prompt.includes('async 与 await'), '系统提示词应携带当前内容标题');
  // 画像文本自带标题，注入时外层已有"【学生长期学习画像】"，不应出现双重表头
  assert.equal(prompt.includes('【学生长期学习档案 Student Brain】'), false, '不应出现重复的画像标题');
  assert.ok(prompt.includes('【学生档案】'), '应保留画像内部结构');
});

test('只有标题没有内容的画像文本等同于"没有画像"', () => {
  const prompt = buildLearningTutorSystemPrompt({ ...BASE_INPUT, studentBrainContext: '【学生长期学习档案 Student Brain】' });

  assert.equal(prompt.includes('【学生长期学习画像】'), false);
  assert.equal(prompt.includes('【如何使用学生画像】'), false);
});

test('画像为空时：完全省略画像段落，也不产生任何占位文本', () => {
  const emptyPrompt = buildLearningTutorSystemPrompt({ ...BASE_INPUT, studentBrainContext: '' });
  const undefinedPrompt = buildLearningTutorSystemPrompt({ ...BASE_INPUT, studentBrainContext: undefined });
  const whitespacePrompt = buildLearningTutorSystemPrompt({ ...BASE_INPUT, studentBrainContext: '   \n  ' });

  for (const prompt of [emptyPrompt, undefinedPrompt, whitespacePrompt]) {
    assert.equal(prompt.includes('【学生长期学习画像】'), false);
    assert.equal(prompt.includes('【如何使用学生画像】'), false);
    assert.equal(prompt.includes('暂无数据'), false);
    assert.equal(prompt.includes('为空'), false);
    assert.equal(prompt.includes('Student Brain'), false);
    // 没有画像时依然是一个可用的导师提示词
    assert.ok(prompt.includes('AILINES AI 的个性化学习导师'));
    assert.ok(prompt.includes('【教学原则】'));
    assert.ok(prompt.includes('【输出要求】'));
  }
});

test('空 Student Brain 快照生成的上下文是空字符串', () => {
  assert.equal(buildStudentBrainPromptContext(makeBrain()), '');
});

test('无论有没有画像，都明确写出"当前明确请求优先于历史偏好"', () => {
  const expected = '学生当前明确的请求优先于任何历史偏好';

  assert.ok(buildLearningTutorSystemPrompt({ ...BASE_INPUT, studentBrainContext: RICH_CONTEXT }).includes(expected));
  assert.ok(buildLearningTutorSystemPrompt({ ...BASE_INPUT }).includes(expected));
});

test('包含薄弱项 / 优势项 / 历史错误 / 讲解偏好四类适配规则', () => {
  const prompt = buildLearningTutorSystemPrompt({ ...BASE_INPUT, studentBrainContext: RICH_CONTEXT });

  assert.ok(prompt.includes('属于学生薄弱项时'), '薄弱项规则');
  assert.ok(prompt.includes('拆成更多中间步骤'), '薄弱项应要求更细的拆解');
  assert.ok(prompt.includes('属于学生已掌握项时'), '优势项规则');
  assert.ok(prompt.includes('减少基础重复解释'), '优势项应减少重复解释');
  assert.ok(prompt.includes('存在相关历史错误时'), '历史错误规则');
  assert.ok(prompt.includes('容易和……混淆'), '历史错误应自然提醒');
  assert.ok(prompt.includes('明确讲解偏好时'), '讲解偏好规则');
});

test('包含"不暴露内部机制 / 不贴标签 / 不以当前表现推翻画像冲突"的约束', () => {
  const prompt = buildLearningTutorSystemPrompt({ ...BASE_INPUT, studentBrainContext: RICH_CONTEXT });

  assert.ok(prompt.includes('不要提及"画像""记忆""系统记录""数据库"'), '不得暴露内部机制');
  assert.ok(prompt.includes('不要根据一次错误给学生贴长期标签'), '不得贴长期标签');
  assert.ok(prompt.includes('以当前对话为准'), '冲突时以当前对话为准');
  assert.ok(prompt.includes('不要假装知道画像里没有的信息'), '不得编造画像');
  assert.ok(prompt.includes('不要因为学生掌握度偏低就幼稚化语言'), '不得幼稚化');
});

test('画像以紧凑文本注入，不携带数据库原始 JSON 结构', () => {
  const prompt = buildLearningTutorSystemPrompt({ ...BASE_INPUT, studentBrainContext: RICH_CONTEXT });

  assert.equal(prompt.includes('"masteryScore"'), false);
  assert.equal(prompt.includes('"knowledgePointId"'), false);
  assert.equal(prompt.includes('"userId"'), false);
  assert.equal(prompt.includes('{"'), false, '系统提示词不应出现原始 JSON 片段');
});

test('画像文本超长时被结构性截断到上限内，且保留标题与档案段', () => {
  const longBrain = makeBrain({
    profile: PROFILE,
    memories: Array.from({ length: 20 }, (_, i) => memoryRow(i, `${'很长的记忆内容'.repeat(60)}-${i}`)),
    strengths: Array.from({ length: 10 }, (_, i) => masteryRow(i, `优势知识点${i}`, 90)),
    weaknesses: Array.from({ length: 10 }, (_, i) => masteryRow(i + 100, `薄弱知识点${i}`, 15)),
    mistakes: Array.from({ length: 10 }, (_, i) => mistakeRow(i, `${'很长的错题题干'.repeat(80)}-${i}`)),
  });

  const context = buildStudentBrainPromptContext(longBrain);

  assert.ok(context.length <= MAX_STUDENT_BRAIN_CONTEXT_LENGTH, `长度 ${context.length} 应不超过 ${MAX_STUDENT_BRAIN_CONTEXT_LENGTH}`);
  assert.ok(context.startsWith('【学生长期学习档案 Student Brain】'), '应保留标题');
  assert.ok(context.includes('【学生档案】'), '应优先保留学生档案段');
  assert.ok(context.split('\n').length > 2);
});

test('画像长度上限小于"不限量"的量级，且与 STUDENT_BRAIN_LIMITS 一致地控制条数', () => {
  assert.ok(MAX_STUDENT_BRAIN_CONTEXT_LENGTH >= 3000 && MAX_STUDENT_BRAIN_CONTEXT_LENGTH <= 5000);
  assert.ok(STUDENT_BRAIN_LIMITS.contextMemories < STUDENT_BRAIN_LIMITS.memories);
});
