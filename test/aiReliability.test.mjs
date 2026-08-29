// AILINES AI — aiClient 可靠性补充测试
// 覆盖：单 provider 重试次数有硬上限（不会无限重试）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';

register(new URL('./alias-loader.mjs', import.meta.url));

const { createChatCompletion } = await import('../lib/ai/aiClient.ts');

const ENV_KEYS = ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL', 'AI_PROVIDER', 'AI_RETRY_ATTEMPTS', 'AI_RETRY_BACKOFF_MS', 'AI_CIRCUIT_FAILURE_THRESHOLD', 'AI_CIRCUIT_OPEN_MS', 'AI_TIMEOUT_MS'];

let portCounter = 6400;

function resetEnv() {
  for (const key of ENV_KEYS) delete process.env[key];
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

test('重试次数有硬上限：maxAttempts 请求 99 次也只尝试 4 次', async () => {
  resetEnv();
  portCounter += 1;
  process.env.AI_BASE_URL = `http://127.0.0.1:${portCounter}/v1`;
  process.env.AI_API_KEY = 'pk-test';
  process.env.AI_MODEL = 'gpt-test';
  process.env.AI_PROVIDER = 'mock-primary';
  process.env.AI_RETRY_ATTEMPTS = '99';
  process.env.AI_RETRY_BACKOFF_MS = '1';
  process.env.AI_CIRCUIT_FAILURE_THRESHOLD = '99';

  const { calls, restore } = installFetch(() => new Response('{"error":"down"}', { status: 503 }));
  try {
    await assert.rejects(
      createChatCompletion({ purpose: 'ask', messages: [{ role: 'user', content: 'hi' }], maxAttempts: 99 }),
      (error) => error instanceof Error && error.type === 'provider_5xx',
    );
    assert.equal(calls.length, 4, '无论请求多少重试次数，单 provider 最多尝试 4 次（硬上限）');
  } finally {
    restore();
    resetEnv();
  }
});
