/**
 * AILINES AI 桌面客户端壳 v0.1（Electron 主进程）
 *
 * 设计原则：
 * - 业务仍然来自服务器，壳只负责启动、加载、提供原生 App 体验。
 * - 远程网页运行在 sandbox + contextIsolation 里，且**没有 preload**，
 *   因此网页拿不到任何 Node / IPC / 文件系统能力。
 * - 服务器地址只来自 ./config（环境变量 AILINES_DESKTOP_URL 可覆盖）。
 * - 断网、5xx、渲染进程崩溃都走客户端自己的错误页，绝不暴露 Chromium / Nginx 原始报错。
 */

const { app, BrowserWindow, Menu, shell, session, screen } = require('electron');
const path = require('node:path');
const config = require('./config');

const isDev = process.env.NODE_ENV === 'development' || process.env.AILINES_DESKTOP_DEV === '1';
const APP_URL = config.getAppUrl();
const ERROR_PAGE = path.join(__dirname, 'error.html');
const SPLASH_PAGE = path.join(__dirname, 'splash.html');
const WINDOW_ICON = path.join(__dirname, 'icon.png');

/** 错误页里「重新连接」使用的自定义协议，由主进程拦截后重新加载服务器。 */
const RETRY_SCHEME = 'ailines-retry:';
/** 首屏加载最长等待时间，超时按连接失败处理。 */
const INITIAL_LOAD_TIMEOUT_MS = 25_000;

let mainWindow = null;
let splashWindow = null;
let initialLoadSettled = false;
let showingErrorPage = false;
let initialLoadTimer = null;

function log(...args) {
  // 只记录壳自身的信息，绝不打印页面内容 / 用户数据。
  console.log(`[AILINES Client v${config.CLIENT_VERSION}]`, ...args);
}

// ---------------------------------------------------------------------------
// 窗口
// ---------------------------------------------------------------------------

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 420,
    height: 520,
    resizable: false,
    frame: false,
    show: true,
    center: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    backgroundColor: '#0b1727',
    title: 'AILINES AI',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      devTools: false,
    },
  });

  splashWindow.removeMenu();
  splashWindow.loadFile(SPLASH_PAGE);
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function closeSplashWindow() {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
  }
  splashWindow = null;
}

function revealMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isVisible()) return;

  // 淡入，避免"啪"一下出现
  mainWindow.setOpacity(0);
  mainWindow.show();
  mainWindow.focus();

  let opacity = 0;
  const timer = setInterval(() => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      clearInterval(timer);
      return;
    }
    opacity = Math.min(1, opacity + 0.15);
    mainWindow.setOpacity(opacity);
    if (opacity >= 1) clearInterval(timer);
  }, 16);

  closeSplashWindow();
}

function settleInitialLoad() {
  if (initialLoadSettled) return;
  initialLoadSettled = true;
  if (initialLoadTimer) {
    clearTimeout(initialLoadTimer);
    initialLoadTimer = null;
  }
}

/** 显示客户端自己的错误页（不暴露任何技术细节）。 */
function showErrorPage() {
  if (showingErrorPage) return;
  showingErrorPage = true;
  settleInitialLoad();
  log('server unavailable, showing client error page');

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.loadFile(ERROR_PAGE).catch(() => {});
    revealMainWindow();
  }
}

/** 重新连接：再次加载服务器；失败会再次回到错误页。 */
function retryConnection() {
  showingErrorPage = false;
  log('retry requested by user');
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.loadURL(APP_URL).catch(() => showErrorPage());
  }
}

function openExternalSafely(targetUrl) {
  try {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
    log('open in system browser:', parsed.host);
    shell.openExternal(targetUrl).catch(() => {});
  } catch {
    // 非法 URL 直接忽略
  }
}

/**
 * 网络设置：默认直连，绕开用户系统代理。
 *
 * 实测（本项目开发机）：国内常见的 Clash / V2Ray 代理工具会把
 * http://103.236.84.172:39001 拦成 502，客户端一打开就进错误页；
 * 切到直连立刻 200。AILINES 的服务器是直连 IP，不需要走代理。
 *
 * 如果你的网络必须先经过代理才能访问服务器，设置环境变量：
 *   AILINES_DESKTOP_USE_SYSTEM_PROXY=1
 * 即可恢复"跟随系统代理"的行为。
 */
async function configureNetwork() {
  if (process.env.AILINES_DESKTOP_USE_SYSTEM_PROXY === '1') {
    log('network mode: system proxy (AILINES_DESKTOP_USE_SYSTEM_PROXY=1)');
    return;
  }
  try {
    await session.defaultSession.setProxy({ mode: 'direct' });
    log(`network mode: direct (bypass hosts: ${config.getProxyBypassHosts().join(', ')})`);
  } catch (error) {
    log('proxy configuration skipped:', error && error.message);
  }
}

// ---------------------------------------------------------------------------
// 导航守卫：内部留在 App，外部交给系统浏览器
// ---------------------------------------------------------------------------

function wireNavigationGuards(win) {
  // target="_blank" / window.open
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (config.isInternalUrl(url)) {
      win.loadURL(url).catch(() => showErrorPage());
    } else {
      openExternalSafely(url);
    }
    // 永远不弹第二个 Chromium 窗口
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith(RETRY_SCHEME)) {
      event.preventDefault();
      retryConnection();
      return;
    }
    if (url.startsWith('file://')) return;
    if (config.isInternalUrl(url)) return;

    event.preventDefault();
    openExternalSafely(url);
  });

  // 服务器 5xx（Nginx 原始错误页）在渲染前拦掉，换成客户端错误页
  win.webContents.session.webRequest.onHeadersReceived((details, callback) => {
    if (details.resourceType === 'mainFrame' && config.isInternalUrl(details.url)) {
      const statusCode = parseStatusCode(details);
      if (statusCode >= 500) {
        callback({ cancel: true });
        showErrorPage();
        return;
      }
    }
    callback({});
  });

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame) return;
    if (validatedURL.startsWith('file://')) return;
    if (errorCode === -3) return; // ERR_ABORTED：用户取消 / 被上面的 5xx 拦截
    if (!config.isInternalUrl(validatedURL)) return;

    log('page load failed:', errorCode, errorDescription);
    showErrorPage();
  });

  win.webContents.on('did-finish-load', () => {
    const current = win.webContents.getURL();
    if (config.isInternalUrl(current)) showingErrorPage = false;
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    log('render process gone:', details && details.reason);
    showErrorPage();
  });
}

function parseStatusCode(details) {
  if (typeof details.statusCode === 'number') return details.statusCode;
  if (typeof details.statusLine === 'string') {
    const parsed = Number.parseInt(details.statusLine.split(' ')[1] || '', 10);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

// ---------------------------------------------------------------------------
// 主窗口
// ---------------------------------------------------------------------------

function createMainWindow() {
  // 窗口默认尺寸不超过屏幕可用区域（小屏笔记本上不能一打开就超出屏幕）
  const { workAreaSize } = screen.getPrimaryDisplay();
  const width = Math.max(960, Math.min(1280, workAreaSize.width - 40));
  const height = Math.max(600, Math.min(860, workAreaSize.height - 60));

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: Math.min(960, width),
    minHeight: Math.min(640, height),
    show: false,
    title: 'AILINES AI',
    backgroundColor: '#0f172a',
    autoHideMenuBar: true,
    icon: WINDOW_ICON,
    webPreferences: {
      // 远程网页不允许获得任何 Node / IPC 能力（不设置 preload）
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: false,
    },
  });

  mainWindow.removeMenu();

  // 窗口标题始终是 AILINES AI，不跟随网页 title
  mainWindow.on('page-title-updated', (event) => event.preventDefault());

  // 禁止网页缩放造成"浏览器感"
  mainWindow.webContents.setVisualZoomLevelLimits(1, 1).catch(() => {});

  wireNavigationGuards(mainWindow);

  mainWindow.once('ready-to-show', () => {
    settleInitialLoad();
    revealMainWindow();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  // 首屏超时：服务器长时间无响应时也进入错误页，而不是一直卡在 Splash
  initialLoadTimer = setTimeout(() => {
    if (!initialLoadSettled) {
      log('initial load timed out');
      showErrorPage();
    }
  }, INITIAL_LOAD_TIMEOUT_MS);

  mainWindow.loadURL(APP_URL).catch(() => showErrorPage());

  if (isDev && process.env.AILINES_DESKTOP_DEVTOOLS === '1') {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }
}

// ---------------------------------------------------------------------------
// 应用生命周期
// ---------------------------------------------------------------------------

// 单实例：重复启动只聚焦已有窗口，不再开第二个
const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    // Windows 任务栏 / 开始菜单身份
    app.setAppUserModelId('com.ailines.ai');
    Menu.setApplicationMenu(null);

    log(`starting, target = ${APP_URL}`);
    log(`allowed in-app hosts = ${[...config.getAllowedHosts()].join(', ')}`);

    configureNetwork().finally(() => {
      createSplashWindow();
      createMainWindow();
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
    });
  });
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
