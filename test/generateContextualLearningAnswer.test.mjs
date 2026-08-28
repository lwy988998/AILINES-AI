// AILINES AI — generateContextualLearningAnswer 测试（mock fetch）
// 覆盖：成功回答（fallbackUsed=false，聊天扣一次额度）、全部 provider 失败 / JSON 解析失败
//       （fallbackUsed=true，聊天不扣额度）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./alias-loader.mjs', import.meta.url));

const { generateContextualLearningAnswer } = await import('../lib/ai/generateContextualLearningAnswer.ts');

const ENV_KEYS = ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL', 'AI_PROVIDER', 'AI_BASE_URL_FALLBACK', 'AI_API_KEY_FALLBACK', 'AI_MODEL_FALLBACK', 'AI_PROVIDER_FALLBACK', 'AI_TIMEOUT_MS', 'AI_CONTEXTUAL_CHAT_TIMEOUT_MS', 'AI_RETRY_ATTEMPTS', 'AI_RETRY_BACKOFF_MS'];

let portCounter = 4200;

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
  process.env.AI_RETRY_ATTEMPTS = '1';
  process.env.AI_RETRY_BACKOFF_MS = '1';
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

const input = {
  question: '奶泡打发到什么温度最好？',
  pageType: 'learn',
  goal: '咖啡拉花入门',
  mode: 'deep',
  phaseName: '基础',
  topic: '奶泡打发',
  contextTitle: '奶泡打发',
  resources: [],
};

test('成功回答：fallbackUsed=false（聊天应扣一次额度）', async () => {
  resetEnv();
  setEnv();
  const { calls, restore } = installFetch(() => mockChatResponse(JSON.stringify({ answer: '打发到 60 度左右最好……', references: [] })));
  try {
    const result = await generateContextualLearningAnswer(input);
    assert.equal(result.fallbackUsed, false);
    assert.ok(result.answer.includes('60'));
    assert.equal(calls.length, 1);
  } finally {
    restore();
    resetEnv();
  }
});

test('全部 provider 失败：fallbackUsed=true（聊天不扣额度）', async () => {
  resetEnv();
  setEnv({ fallback: true });
  const { calls, restore } = installFetch(() => new Response('{"error":"down"}', { status: 503 }));
  try {
    const result = await generateContextualLearningAnswer(input);
    assert.equal(result.fallbackUsed, true);
    assert.ok(result.answer.includes('暂未生成完成'));
    assert.equal(calls.length, 2, 'primary 与 fallback 各尝试一次');
  } finally {
    restore();
    resetEnv();
  }
});

test('JSON 解析失败：fallbackUsed=true（聊天不扣额度）', async () => {
  resetEnv();
  setEnv();
  const { calls, restore } = installFetch(() => mockChatResponse('抱歉，返回了非 JSON 的文本内容。'));
  try {
    const result = await generateContextualLearningAnswer(input);
    assert.equal(result.fallbackUsed, true);
    assert.equal(calls.length, 1);
  } finally {
    restore();
    resetEnv();
  }
});
