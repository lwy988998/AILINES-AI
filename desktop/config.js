/**
 * AILINES AI 客户端壳 —— 统一配置（唯一地址来源）。
 *
 * 服务器地址只在这里定义，不要在其它文件里散落硬编码。
 * 优先级：
 *   1. 环境变量 AILINES_DESKTOP_URL（开发/临时指向其它服务时使用）
 *   2. 生产默认地址 PRODUCTION_URL
 *
 * 正式互联网地址：https://lwy1025.top
 * 旧的 IP:39001 只作为预览 / 应急调试入口保留（不作为正式资源地址）。
 */

/** 正式生产地址（唯一正式 Origin）。 */
const PRODUCTION_URL = 'https://lwy1025.top';

/** 开发地址。 */
const DEVELOPMENT_URL = 'http://localhost:3000';

/**
 * 旧预览入口：不参与正式访问，只用于 UI 预览与应急调试。
 * 保留在 App 内可导航白名单里，方便对比预览版与正式版。
 */
const LEGACY_PREVIEW_URL = 'http://103.236.84.172:39001';

/** 客户端壳版本，用于日志与关于信息（不显示在主界面）。 */
const CLIENT_VERSION = '0.1.0';

function normalizeUrl(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed) return '';
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
  return withProtocol.endsWith('/') ? withProtocol : `${withProtocol}/`;
}

/** 当前应加载的服务器地址。 */
function getAppUrl() {
  const fromEnv = normalizeUrl(process.env.AILINES_DESKTOP_URL);
  if (fromEnv) return fromEnv;
  return normalizeUrl(process.env.NODE_ENV === 'development' ? DEVELOPMENT_URL : PRODUCTION_URL);
}

/**
 * App 内部允许导航的 host 白名单（含端口）。
 * 只有这些 host 会在客户端窗口内打开，其它一律交给系统浏览器。
 */
function getAllowedHosts() {
  const hosts = new Set();
  for (const url of [getAppUrl(), PRODUCTION_URL, DEVELOPMENT_URL, LEGACY_PREVIEW_URL]) {
    try {
      const parsed = new URL(url);
      hosts.add(parsed.host);
      // www 也要能在 App 内打开（它会 301 到 apex）
      if (parsed.hostname === 'lwy1025.top') hosts.add('www.lwy1025.top');
    } catch {
      // 忽略无法解析的地址
    }
  }
  return hosts;
}

/** 是否属于 AILINES 自身地址（允许在 App 内导航）。 */
function isInternalUrl(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    return getAllowedHosts().has(parsed.host);
  } catch {
    return false;
  }
}

/**
 * 不走系统代理的 host（不带端口）。
 * 国内很多同学常驻 Clash / V2Ray 这类代理工具，直连 IP 会被拦成 502；
 * 正式域名走 HTTPS 之后一般不再受影响，但保留绕过更稳妥。
 */
function getProxyBypassHosts() {
  const hosts = new Set(['localhost', '127.0.0.1', '10.0.2.2']);
  for (const url of [getAppUrl(), PRODUCTION_URL, DEVELOPMENT_URL, LEGACY_PREVIEW_URL]) {
    try {
      hosts.add(new URL(url).hostname);
    } catch {
      // 忽略无法解析的地址
    }
  }
  return [...hosts];
}

module.exports = {
  CLIENT_VERSION,
  PRODUCTION_URL,
  DEVELOPMENT_URL,
  LEGACY_PREVIEW_URL,
  getAppUrl,
  getAllowedHosts,
  getProxyBypassHosts,
  isInternalUrl,
  normalizeUrl,
};
