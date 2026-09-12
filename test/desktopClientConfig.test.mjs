// AILINES AI 客户端壳 —— URL 白名单与代理绕过配置测试
//
// 客户端最重要的一条安全边界：只有 AILINES 自己的 host 能在 App 内打开，
// 其它一律交给系统浏览器（不要出现"只要是 http 就允许"）。
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

function loadConfig(env = {}) {
  for (const [key, value] of Object.entries(env)) process.env[key] = value;
  const configPath = path.join(ROOT, 'desktop', 'config.js');
  delete require.cache[require.resolve(configPath)];
  return require(configPath);
}

function clearEnv() {
  delete process.env.AILINES_DESKTOP_URL;
  delete process.env.NODE_ENV;
}

test('默认生产地址是正式域名 https://lwy1025.top', () => {
  clearEnv();
  const config = loadConfig({ AILINES_DESKTOP_URL: '' });
  assert.equal(config.getAppUrl(), 'https://lwy1025.top/');
  assert.equal(config.PRODUCTION_URL, 'https://lwy1025.top');
  assert.equal(config.CLIENT_VERSION, '0.1.0');
});

test('AILINES_DESKTOP_URL 可以覆盖服务器地址，并自动补协议与斜杠', () => {
  clearEnv();
  assert.equal(loadConfig({ AILINES_DESKTOP_URL: 'https://app.ailines.com' }).getAppUrl(), 'https://app.ailines.com/');
  assert.equal(loadConfig({ AILINES_DESKTOP_URL: 'ailines.example.com:8443' }).getAppUrl(), 'http://ailines.example.com:8443/');
  clearEnv();
});

test('AILINES 自己的地址允许在 App 内导航（含 www 与旧预览入口）', () => {
  clearEnv();
  const config = loadConfig({ AILINES_DESKTOP_URL: '' });
  assert.equal(config.isInternalUrl('https://lwy1025.top/'), true);
  assert.equal(config.isInternalUrl('https://lwy1025.top/login'), true);
  assert.equal(config.isInternalUrl('https://lwy1025.top/learn?courseId=x'), true);
  assert.equal(config.isInternalUrl('https://www.lwy1025.top/'), true, 'www 会 301 到 apex，允许在 App 内跟随');
  assert.equal(config.isInternalUrl('http://localhost:3000/'), true);
  assert.equal(config.isInternalUrl('http://103.236.84.172:39001/'), true, '旧预览入口保留在 App 内');
});

test('第三方站点一律不在 App 内打开（不是"只要 http 就允许"）', () => {
  clearEnv();
  const config = loadConfig({ AILINES_DESKTOP_URL: '' });
  const external = [
    'https://github.com/lwy988998/AILINES-AI',
    'https://www.bilibili.com/video/BV1xx',
    'https://docs.python.org/zh-cn/3/library/asyncio.html',
    'https://lwy1025.top.evil.com/',      // 后缀伪装
    'https://evil-lwy1025.top/',          // 前缀伪装
    'https://lwy1025.top:8443/',          // 换端口也不行
    'http://103.236.84.173:39001/',       // 换 IP 也不行
    'http://evil.example.com/',
  ];
  for (const url of external) {
    assert.equal(config.isInternalUrl(url), false, `${url} 不应在 App 内打开`);
  }
});

test('非 http(s) 协议一律不认为是内部地址', () => {
  clearEnv();
  const config = loadConfig({ AILINES_DESKTOP_URL: '' });
  for (const url of ['file:///C:/Windows/System32/', 'javascript:alert(1)', 'ailines-retry://reconnect', 'not a url']) {
    assert.equal(config.isInternalUrl(url), false);
  }
});

test('覆盖后的自定义域名自动进入白名单与代理绕过列表', () => {
  clearEnv();
  const config = loadConfig({ AILINES_DESKTOP_URL: 'https://app.ailines.com' });
  assert.equal(config.isInternalUrl('https://app.ailines.com/learn'), true);
  assert.equal(config.isInternalUrl('https://lwy1025.top/'), true, '正式域名仍然可用');
  assert.ok(config.getProxyBypassHosts().includes('app.ailines.com'));
  assert.ok(config.getProxyBypassHosts().includes('lwy1025.top'));
  assert.ok(config.getProxyBypassHosts().includes('localhost'));
  clearEnv();
});
