// AILINES AI — generateLearningAnswer 测试（mock fetch，不依赖真实 API key / 生产服务）
// 覆盖：AI 成功生成、全部 provider 失败（返回兜底）、JSON 解析失败（返回兜底）、
//       质量校验失败（重试后仍失败，返回兜底）、无搜索资源时主体生成仍可继续。
// 兜底答案 notice 必填且 lessonSteps 为空 —— 页面据此不扣 learn_generate 额度。
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./alias-loader.mjs', import.meta.url));

const { generateLearningAnswer } = await import('../lib/ai/generateLearningAnswer.ts');

const ENV_KEYS = [
  'AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL', 'AI_PROVIDER',
  'AI_BASE_URL_FALLBACK', 'AI_API_KEY_FALLBACK', 'AI_MODEL_FALLBACK', 'AI_PROVIDER_FALLBACK',
  'AI_TIMEOUT_MS', 'AI_LEARNING_TIMEOUT_MS',
];

let portCounter = 3100;

function resetEnv() {
  for (const key of ENV_KEYS) delete process.env[key];
}

function setEnv({ fallback = false } = {}) {
  portCounter += 1;
  const base = `http://127.0.0.1:${portCounter}/v1`;
  process.env.AI_BASE_URL = base;
  process.env.AI_API_KEY = 'pk-test';
  process.env.AI_MODEL = 'gpt-test';
  process.env.AI_PROVIDER = 'mock-primary';
  if (fallback) {
    process.env.AI_BASE_URL_FALLBACK = `http://127.0.0.1:${portCounter + 1}/v1`;
    process.env.AI_API_KEY_FALLBACK = 'fk-test';
    process.env.AI_MODEL_FALLBACK = 'deepseek-test';
    process.env.AI_PROVIDER_FALLBACK = 'mock-fallback';
  }
}

function mockChatResponse(content) {
  return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
}

function installFetch(handler) {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const record = { url: String(url), body: init?.body ? JSON.parse(String(init.body)) : null };
    calls.push(record);
    return handler(record, calls.length);
  };
  return { calls, restore: () => { globalThis.fetch = originalFetch; } };
}

const validAnswer = {
  inferredDomain: 'coffee',
  title: '奶泡打发的完整步骤',
  summary: '这节课教你在家打发奶泡：从选牛奶、加热温度到打发出绵密奶泡并倒入咖啡，适合零基础咖啡爱好者。',
  keyConcepts: ['牛奶脂肪含量', '蒸汽棒角度', '打发温度', '绵密奶泡标准', '拉花缸手法'],
  lessonSteps: [
    { title: '准备牛奶和工具', explanation: '先选全脂牛奶并冷藏，准备好拉花缸和蒸汽棒，检查咖啡机蒸汽压力正常。', example: '用 200ml 全脂牛奶装进拉花缸，冷藏到 4 度再开始。', action: '把牛奶和拉花缸准备好，打开蒸汽 5 秒排出冷凝水。', check: '能说出为什么冷藏牛奶更容易打发。' },
    { title: '控制蒸汽棒角度和深度', explanation: '蒸汽棒头插入牛奶液面下方 1 厘米，倾斜 45 度，先开小蒸汽让液面旋转。', example: '角度错了会出大泡，正确角度能形成旋涡让奶泡细腻。', action: '练习让牛奶在缸里形成稳定旋涡，持续 10 秒。', check: '能看到牛奶旋转且没有飞溅大泡。' },
    { title: '观察温度打发到 60 度', explanation: '打发到 60 度左右停止，用手背感受缸壁温热，此时奶泡绵密有光泽。', example: '超过 65 度会破坏蛋白质，奶泡变粗变稀。', action: '用手背测温并记录停止时间，对比两次打发结果。', check: '能描述 60 度时奶泡的质地。' },
    { title: '敲缸和倒入咖啡', explanation: '打发完成后轻敲桌面震碎大泡，再旋转拉花缸让奶泡和牛奶融合，然后倒入浓缩咖啡。', example: '先倒入少量奶泡固定液面，再从中心注入形成图案。', action: '完成一杯拿铁的奶泡倒入。', check: '成品表面有绵密奶泡且能保持 1 分钟。' },
  ],
  examples: [
    { title: '一杯标准拿铁的做法', content: '用 200ml 全脂牛奶打发出绵密奶泡，倒入双份浓缩咖啡中形成拉花。', solution: ['冷藏牛奶并准备工具', '打发到 60 度并敲缸', '从中心注入形成图案', '检查奶泡持久度'] },
  ],
  practice: [
    { title: '练习一：空缸打发出旋涡', difficulty: '入门', task: '不放咖啡，只练习让牛奶在缸内旋转 20 秒并记录状态。', check: '旋涡稳定、无大泡、缸壁温热时停止。' },
    { title: '练习二：完成一杯奶泡成品', difficulty: '进阶', task: '打发出绵密奶泡并倒入咖啡，拍照记录成品。', check: '奶泡绵密、能保持 1 分钟不塌陷。' },
  ],
  quiz: [
    { question: '打发奶泡的最佳温度是多少？', options: ['40 度', '50 度', '60 度', '80 度'], answerIndex: 2, explanation: '60 度左右奶泡最绵密，超过 65 度会变粗。' },
    { question: '蒸汽棒插入液面多深合适？', options: ['紧贴表面', '液面下 1 厘米', '缸底', '液面上方'], answerIndex: 1, explanation: '液面下约 1 厘米并倾斜 45 度最合适。' },
    { question: '为什么打发前要排出冷凝水？', options: ['省电', '避免稀释牛奶', '让咖啡更浓', '清洁机器'], answerIndex: 1, explanation: '冷凝水会稀释牛奶，影响奶泡质地。' },
  ],
  commonMistakes: ['蒸汽棒插太深导致牛奶过热', '温度超过 65 度奶泡变粗', '忽略冷藏牛奶导致难打发', '倒入时破坏奶泡结构'],
  checkpoint: ['能说出奶泡打发三步流程', '能在 60 度停止并描述质地', '能完成一杯可保存 1 分钟的奶泡成品'],
  resourceSummary: '结合牛奶打发原理和咖啡机操作资料，把奶泡打发拆成可练习的四个步骤。',
  references: [],
};

const input = { goal: '咖啡拉花入门', phaseName: '基础', topic: '奶泡打发', mode: 'deep', resources: [] };

test('AI 成功生成：返回通过质量校验的完整内容（无 notice）', async () => {
  resetEnv();
  setEnv();
  const { calls, restore } = installFetch(() => mockChatResponse(JSON.stringify(validAnswer)));
  try {
    const answer = await generateLearningAnswer(input);
    assert.equal(answer.notice, undefined);
    assert.ok(answer.title.includes('奶泡'));
    assert.equal(answer.lessonSteps.length, 4);
    assert.equal(answer.practice.length, 2);
    assert.equal(calls.length, 1);
  } finally {
    restore();
    resetEnv();
  }
});

test('全部 provider 失败：返回兜底答案（notice 必填、lessonSteps 为空）', async () => {
  resetEnv();
  setEnv({ fallback: true });
  const { calls, restore } = installFetch(() => new Response('{"error":"down"}', { status: 503 }));
  try {
    const answer = await generateLearningAnswer(input);
    assert.ok(answer.notice, '兜底答案必须带 notice（页面据此不扣额度）');
    assert.equal(answer.lessonSteps.length, 0);
    assert.equal(calls.length, 2, 'primary 与 fallback 各尝试一次');
  } finally {
    restore();
    resetEnv();
  }
});

test('JSON 解析失败：返回兜底答案（不扣额度路径）', async () => {
  resetEnv();
  setEnv();
  const { calls, restore } = installFetch(() => mockChatResponse('很抱歉，我无法生成完整 JSON 内容，以下是一些说明……'));
  try {
    const answer = await generateLearningAnswer(input);
    assert.ok(answer.notice, '解析失败必须走兜底并带 notice');
    assert.equal(answer.lessonSteps.length, 0);
    assert.equal(calls.length, 1);
  } finally {
    restore();
    resetEnv();
  }
});

test('质量校验失败（重试后仍失败）：返回兜底答案', async () => {
  resetEnv();
  setEnv();
  const badAnswer = { title: '空内容', summary: '空', keyConcepts: [], lessonSteps: [], examples: [], practice: [], quiz: [], commonMistakes: [], checkpoint: [], resourceSummary: '', references: [] };
  const { calls, restore } = installFetch(() => mockChatResponse(JSON.stringify(badAnswer)));
  try {
    const answer = await generateLearningAnswer(input);
    assert.ok(answer.notice, '质量拒绝后必须走兜底并带 notice');
    assert.equal(answer.lessonSteps.length, 0);
    assert.equal(calls.length, 2, '质量失败触发一次带修正后缀的重试');
  } finally {
    restore();
    resetEnv();
  }
});

test('搜索资源为空（搜索全部失败降级）：主体生成仍可继续', async () => {
  resetEnv();
  setEnv();
  const { calls, restore } = installFetch(() => mockChatResponse(JSON.stringify(validAnswer)));
  try {
    const answer = await generateLearningAnswer({ ...input, resources: [] });
    assert.equal(answer.notice, undefined);
    assert.ok(answer.lessonSteps.length >= 3, '无搜索资源时正文仍完整生成');
    assert.equal(calls.length, 1);
  } finally {
    restore();
    resetEnv();
  }
});

test('references 标题含「基础课程」等真实标题词：不误判为泛化内容，生成成功', async () => {
  resetEnv();
  setEnv();
  const resources = [
    {
      title: '咖啡拉花基础课程 - B站',
      source: 'B站',
      description: '奶泡打发和拉花练习资料',
      url: 'https://example.com/latte-1',
      type: 'video',
    },
    {
      title: '奶泡打发从零到入门教程',
      source: '示例站',
      description: '奶泡温度与蒸汽棒操作说明',
      url: 'https://example.com/milk-1',
      type: 'article',
    },
  ];
  const answerWithRealTitles = {
    ...validAnswer,
    references: [
      { title: '咖啡拉花基础课程 - B站', source: 'B站', url: 'https://example.com/latte-1', type: 'video' },
      { title: '奶泡打发从零到入门教程', source: '示例站', url: 'https://example.com/milk-1', type: 'article' },
    ],
  };
  const { calls, restore } = installFetch(() => mockChatResponse(JSON.stringify(answerWithRealTitles)));
  try {
    const answer = await generateLearningAnswer({ ...input, resources });
    assert.equal(answer.notice, undefined, 'references 标题含「基础课程」不应导致质量拒绝');
    assert.equal(answer.lessonSteps.length, 4);
    assert.equal(answer.references.length, 2, '真实搜索资源对应的引用应被保留');
    assert.equal(answer.references[0].title, '咖啡拉花基础课程 - B站');
    assert.equal(calls.length, 1, '不应触发重试');
  } finally {
    restore();
    resetEnv();
  }
});
