// AILINES AI — 搜索降级测试（mock fetch，不依赖真实搜索 key / 生产服务）
// 覆盖：搜索 provider 全部失败抛出明确错误（页面捕获后降级为空资源）、
//       主 provider 失败时自动切换 fallback、主 provider 成功时正常返回。
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { unlink } from 'node:fs/promises';

register(new URL('./alias-loader.mjs', import.meta.url));

const { detectLearningDomain } = await import('../lib/learningDomain.ts');
const { ResourceSearchError, searchResources } = await import('../lib/search/searchResources.ts');

const ENV_KEYS = ['SEARCH_PROVIDER', 'SEARCH_FALLBACK_PROVIDER', 'TAVILY_API_KEY', 'BOCHA_API_KEY', 'BOCHA_API_KEY_BACKUP', 'BOCHA_BASE_URL'];

function resetEnv() {
  for (const key of ENV_KEYS) delete process.env[key];
}

function setEnv() {
  process.env.SEARCH_PROVIDER = 'tavily';
  process.env.SEARCH_FALLBACK_PROVIDER = 'bocha';
  process.env.TAVILY_API_KEY = 'tk-test';
  process.env.BOCHA_API_KEY = 'bk-test';
  process.env.BOCHA_API_KEY_BACKUP = 'bk-backup-test';
  process.env.BOCHA_BASE_URL = 'http://127.0.0.1:5999';
}

function tavilyOkResponse() {
  return new Response(JSON.stringify({
    results: [
      { title: '咖啡拉花入门教程', url: 'https://example.com/latte-art', content: '奶泡打发的完整教程与常见错误', score: 0.92 },
      { title: '奶泡打发温度指南', url: 'https://example.com/milk-foam', content: '60 度左右最佳，超过 65 度会变粗', score: 0.88 },
    ],
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function bochaOkResponse() {
  return new Response(JSON.stringify({
    data: {
      webPages: {
        value: [
          { name: '咖啡拉花从零开始', url: 'https://example.com/bocha-1', summary: '蒸汽棒角度与旋涡练习', siteName: '示例站' },
          { name: '家用咖啡机奶泡打发', url: 'https://example.com/bocha-2', summary: '冷藏牛奶更容易打发', siteName: '示例站' },
        ],
      },
    },
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });
}

function installFetch(handler) {
  const calls = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const headers = init?.headers ?? {};
    const record = {
      url: String(url),
      body: init?.body ? JSON.parse(String(init.body)) : null,
      auth: headers.Authorization ?? headers.authorization ?? null,
    };
    calls.push(record);
    return handler(record, calls.length);
  };
  return { calls, restore: () => { globalThis.fetch = originalFetch; } };
}

function cacheFilePath(goal, primary, fallback) {
  const key = createHash('sha256')
    .update(`${primary}:${fallback || 'none'}:${detectLearningDomain(goal)}:${goal.trim().replace(/\s+/g, ' ').toLowerCase()}`)
    .digest('hex');
  return path.join(process.cwd(), 'data', 'resource-search-cache', `${key}.json`);
}

async function cleanupCache(goal, primary = 'tavily', fallback = 'bocha') {
  try {
    await unlink(cacheFilePath(goal, primary, fallback));
  } catch {
    // 文件不存在则忽略
  }
}

test('搜索 provider 全部失败：抛出可重试的 ResourceSearchError(502)，且不写缓存', async () => {
  resetEnv();
  setEnv();
  const goal = `搜索全部失败降级测试-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const { calls, restore } = installFetch(() => new Response('{"error":"down"}', { status: 503 }));
  try {
    await assert.rejects(
      searchResources(goal),
      (error) => error instanceof ResourceSearchError && error.status === 502,
    );
    assert.ok(calls.length >= 2, 'primary 与 fallback 都被尝试');
    assert.equal(existsSync(cacheFilePath(goal)), false, '失败路径不得写缓存文件');
  } finally {
    restore();
    resetEnv();
  }
});

test('主 provider 失败、fallback 成功：正常返回资源（fallbackUsed=true）', async () => {
  resetEnv();
  setEnv();
  const goal = `搜索 fallback 成功测试-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const { calls, restore } = installFetch((record) => {
    if (record.url.includes('tavily')) return new Response('{"error":"down"}', { status: 502 });
    return bochaOkResponse();
  });
  try {
    const result = await searchResources(goal);
    assert.equal(result.fallbackUsed, true);
    assert.equal(result.provider, 'bocha');
    assert.ok(result.resources.length > 0);
    assert.ok(calls.length >= 1);
  } finally {
    await cleanupCache(goal);
    restore();
    resetEnv();
  }
});

test('主 provider 成功：返回资源且不触发 fallback', async () => {
  resetEnv();
  setEnv();
  const goal = `搜索主 provider 成功测试-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const { calls, restore } = installFetch((record) => {
    if (record.url.includes('tavily')) return tavilyOkResponse();
    return bochaOkResponse();
  });
  try {
    const result = await searchResources(goal);
    assert.equal(result.fallbackUsed, false);
    assert.equal(result.provider, 'tavily');
    assert.ok(result.resources.length > 0);
    assert.ok(calls.length >= 1, '主 provider 至少被调用一次');
    assert.ok(calls.every((call) => call.url.includes('tavily')), '主 provider 成功时不应调用 fallback');
  } finally {
    await cleanupCache(goal);
    restore();
    resetEnv();
  }
});

test('Bocha 主 key 额度不足：自动切换备用 key 重试成功', async () => {
  resetEnv();
  setEnv();
  const { searchBocha, BochaQuotaError } = await import('../lib/search/bochaClient.ts');
  const authorizations = [];
  const { calls, restore } = installFetch((record) => {
    authorizations.push(record.auth);
    if (calls.length === 1) {
      return new Response(JSON.stringify({ error: { message: 'Insufficient Balance' } }), {
        status: 402,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return bochaOkResponse();
  });
  try {
    const results = await searchBocha('咖啡拉花');
    assert.ok(results.length > 0, '切到备用 key 后应返回结果');
    assert.equal(calls.length, 2, '主 key 失败后应重试备用 key');
    assert.equal(authorizations[0], 'Bearer bk-test');
    assert.equal(authorizations[1], 'Bearer bk-backup-test');
  } finally {
    restore();
    resetEnv();
  }
});

test('Bocha 全部 key 额度不足：抛出 BochaQuotaError', async () => {
  resetEnv();
  setEnv();
  const { searchBocha, BochaQuotaError } = await import('../lib/search/bochaClient.ts');
  const { calls, restore } = installFetch(() => new Response(JSON.stringify({ error: { code: 'quota' } }), { status: 429 }));
  try {
    await assert.rejects(searchBocha('咖啡拉花'), BochaQuotaError);
    assert.equal(calls.length, 2, '主 key 与备用 key 都应被尝试');
  } finally {
    restore();
    resetEnv();
  }
});

test('Bocha 无任何 key：抛出 key missing 错误', async () => {
  resetEnv();
  const { searchBocha } = await import('../lib/search/bochaClient.ts');
  await assert.rejects(searchBocha('咖啡拉花'), /key missing/);
});
