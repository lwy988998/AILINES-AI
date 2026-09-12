# AILINES AI

AILINES AI 是面向普通用户与学生的 AI 学习规划助手。用户输入学习目标后，产品会生成学习路线、课程结构、开源资源与项目实战路径。

**正式互联网地址：<https://lwy1025.top>**（`www.lwy1025.top` 301 跳到主域名）

> 旧的 `http://103.236.84.172:39001` 仅保留为 UI 预览 / 应急调试入口，不再是正式入口。

## 技术栈

- Next.js
- React
- TypeScript
- Tailwind CSS

## 本地启动

```bash
npm install
npm run dev
```

默认访问：<http://localhost:3000>

> 国内网络下 `npm install` 若因 Electron binary 从 GitHub 下载失败（`fetch failed`），项目已内置
> `.npmrc` 的 `electron_mirror=https://registry.npmmirror.com/-/binary/electron/`，
> 重新执行 `npm install`（或 `node node_modules/electron/install.js`）即可从镜像补齐二进制。
> 也可手动设置环境变量 `ELECTRON_MIRROR` 指向任意可用镜像。

## 桌面客户端（Windows EXE）

AILINES AI 桌面客户端是一个 **Electron 承载壳**：业务始终来自服务器，客户端只负责启动、加载与原生体验。

```text
AILINES AI.exe  →  Electron 客户端壳  →  远程 AILINES Web App
```

**它看起来是 App，不是浏览器**：没有地址栏、没有前进后退、没有浏览器菜单；有自己的启动画面、
自己的加载状态、自己的断网页面、外部链接交给系统浏览器打开。

### 目录结构

```text
desktop/
├─ main.js      Electron 主进程（窗口 / Splash / 断网页 / 外链 / 安全策略）
├─ config.js    统一配置：服务器地址、URL 白名单、代理绕过（唯一地址来源）
├─ splash.html  启动画面（品牌色 + Logo + 加载动画，纯静态）
├─ error.html   断网 / 服务不可用页面（含「重新连接」）
├─ icon.ico     Windows 应用图标（脚本生成）
└─ icon.png     窗口图标
```

### 服务器地址怎么设置

地址只在 `desktop/config.js` 里定义，不在其它文件散落硬编码：

| 优先级 | 来源 | 说明 |
| --- | --- | --- |
| 1 | 环境变量 `AILINES_DESKTOP_URL` | 开发或临时指向别的服务 |
| 2 | `desktop/config.js` 的 `PRODUCTION_URL` | 默认 `https://lwy1025.top`（正式域名） |

```bash
# 指向本地开发服务
AILINES_DESKTOP_URL=http://localhost:3000 npm run desktop

# Windows PowerShell
$env:AILINES_DESKTOP_URL="https://lwy1025.top"; npm run desktop
```

旧预览入口 `http://103.236.84.172:39001` 仍然保留在 App 内可导航白名单里，
方便对照 UI 预览与应急调试，但**不作为正式地址**。
换正式域名只需要改 `PRODUCTION_URL` 这一个值（或注入环境变量），**不需要动其它代码**。
`npm run dev` + `npm run desktop` 时默认走本地 `http://localhost:3000`（因为 `NODE_ENV=development`）。

### 开发

```bash
npm run dev        # 先起 Next 服务
npm run desktop    # 再起桌面壳（默认本地地址）
```

`AILINES_DESKTOP_DEVTOOLS=1` 可以在开发模式下打开 DevTools；生产构建不会打开。

### 构建 EXE

```bash
npm run desktop:build          # 产出 release/AILINES-AI-Setup-0.1.0.exe（NSIS 安装包）
npm run desktop:build:dir      # 只产出 release/win-unpacked/（免安装，便于快速验证）
```

> 国内网络构建失败时（Electron / NSIS 工具从 GitHub 下载超时），设置镜像后重试：
>
> ```powershell
> $env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
> $env:ELECTRON_BUILDER_BINARIES_DOWNLOAD_OVERRIDE_URL = "https://npmmirror.com/mirrors/electron-builder-binaries"
> npm run desktop:build
> ```

### 代理与网络说明

客户端**默认直连**，不跟随系统代理（`mode: 'direct'`）。此前用 IP:39001 时实测国内常见的
Clash / V2Ray 代理工具会把它拦成 502，导致一打开就进断网页；正式域名走 HTTPS 后基本不再受影响，
但保留直连更稳妥。

如果你的网络必须先经过代理才能访问服务器：

```powershell
$env:AILINES_DESKTOP_USE_SYSTEM_PROXY="1"
```

### 安全策略

- `nodeIntegration: false`、`contextIsolation: true`、`sandbox: true`，**并且没有 preload**，
  远程网页拿不到任何 Node / IPC / 文件系统能力。
- 只允许 AILINES 自己的 host 在窗口内导航；`github.com`、`bilibili.com` 等一律
  `shell.openExternal()` 交给系统浏览器；`target="_blank"` / `window.open` 也不会开第二个窗口。
- 服务器返回 5xx（如 Nginx 502）时在渲染前拦截，换成客户端自己的错误页。

## Android 客户端（APK）

目录 `android/`，**Kotlin + 原生 WebView 的最小工程，零 AndroidX / 零第三方依赖**。

```text
android/app/src/main/java/com/ailines/ai/
├─ MainActivity.kt   WebView 壳：加载 / 返回键 / 外部链接 / 文件选择 / 断网页
└─ AppConfig.kt      统一配置：服务器地址与 host 白名单
```

| 项目 | 值 |
| --- | --- |
| 包名 | `com.ailines.ai` |
| minSdk / targetSdk | 24 / 34 |
| 权限 | 只有 `INTERNET` 与 `ACCESS_NETWORK_STATE`（不申请相机 / 麦克风 / 定位） |
| WebView | JavaScript + DOM Storage 开启；Cookie 持久化且**从不清理** |
| 返回键 | 有历史先回上一页 → 不在首页先回首页 → 才退出 App |
| 外部链接 | 非 AILINES host 一律 `ACTION_VIEW` 交给系统浏览器 |
| JS Bridge | **完全没有** `addJavascriptInterface`，网页拿不到原生能力 |

### 构建 APK

```bash
cd android
./gradlew assembleDebug      # 产出 app/build/outputs/apk/debug/app-debug.apk（可装真机测试）
./gradlew assembleRelease     # 产出 app/build/outputs/apk/release/app-release-unsigned.apk（未签名）
```

- 构建需要 **JDK 17** 与 Android SDK（platform 34 + build-tools 34.0.0），
  SDK 路径写在 `android/local.properties`（该文件不入库）。
- 服务器地址同样可以在构建时覆盖：`./gradlew assembleDebug -PailinesAppUrl=https://example.com`
- **正式发布前必须配置签名**：`assembleRelease` 默认产出**未签名** APK，无法直接安装分发。

### 明文 HTTP：release 已完全禁止

正式地址已切换到 HTTPS（`https://lwy1025.top`），因此：

| 构建类型 | 网络安全配置 | 明文 HTTP |
| --- | --- | --- |
| **release** | `android/app/src/main/res/xml/network_security_config.xml` | **完全禁止**（只有 `cleartextTrafficPermitted="false"`） |
| debug | `android/app/src/debug/res/xml/network_security_config.xml` | 只对 `localhost` / `10.0.2.2` / 旧预览 IP 放行，便于本地调试 |

正式包（release）不包含任何明文例外，也不依赖 `http://103.236.84.172`。
打包后可用 `aapt2 dump xmltree --file AndroidManifest.xml app-release-unsigned.apk` 复核。

## 质量检查

```bash
npm run lint   # ESLint 9 flat config（eslint .）
npm test       # 零依赖冒烟测试（node:test + Node 原生 TS type-stripping）
npm run build
```

## AI 配置

课程生成使用 OpenAI-compatible Chat Completions 接口：

```bash
AI_BASE_URL=https://api.deepseek.com
AI_API_KEY=your-api-key
AI_MODEL=deepseek-chat
```

可选 fallback provider：

```bash
AI_BASE_URL_FALLBACK=
AI_API_KEY_FALLBACK=
AI_MODEL_FALLBACK=
AI_PROVIDER_FALLBACK=
AI_BASE_URL_SECONDARY=
AI_API_KEY_SECONDARY=
AI_MODEL_SECONDARY=
AI_PROVIDER_SECONDARY=
```

当主 provider 网络不可达、超时、限流或 5xx 时，会尝试 fallback；鉴权错误需要先修正密钥或权限。

## 构建验证

```bash
npm run build
```

## 生产部署

Web 端生产环境要求 Node.js 20.9+（推荐 Node.js 22 LTS）、npm、Nginx 和 PM2。当前数据库为 Prisma + SQLite，生产环境必须使用独立的持久化文件，并保持 PM2 单实例运行。

```bash
git clone https://github.com/lwy988998/AILINES-AI.git
cd AILINES-AI
npm ci
cp .env.production.example .env.production.local
npx prisma generate
npx prisma migrate deploy
npm run build
pm2 start ecosystem.config.cjs
pm2 save
```

默认生产数据库配置为 `file:/www/wwwroot/AILINES-AI/data/production.db`。部署前需要创建 `data` 目录，并在 `.env.production.local` 中填写真实 AI、搜索和数据库配置。该环境文件及数据库文件均不得提交或上传到公开仓库。

Nginx 应反向代理到 `http://127.0.0.1:3000`，公网只开放 80/443；域名、SSL、宝塔配置、数据库备份、更新回滚和故障排查详见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

## AI 输出容错

- `lib/ai/parseAIJson.ts` 对模型输出做容错解析：剥离 Markdown 代码块、提取 JSON 对象、
  修复尾逗号/全角引号/行注释/控制字符，并支持截断内容的“最长可解析前缀”修复。
- `lib/ai/generatePlan.ts` 遇到 JSON 解析失败不会直接拒绝，而是带着“只输出严格 JSON”的
  提示重试，再失败则进入修复轮（repair pass）；仍失败才报 `COURSE_QUALITY_REJECTED`。

## 当前页面

- `/`：MVP 首页，包含品牌视觉、学习目标输入、快捷示例和能力摘要。
- `/plan`：方案生成占位页，通过 `goal` query 参数展示用户输入。

## 品牌素材

首页使用 `public/ailines-wallpaper.jpg` 作为 AILINES AI 品牌视觉素材。

## Student Brain

Student Brain 是 AILINES AI 的「学生长期学习记忆系统」：为每个正式用户建立一份长期保存的学习档案，
让 AI 长期了解这个学生的学习目标、掌握了什么、哪些知识薄弱、最近在学什么、学习偏好、常见错误与学习状态。

当前版本为 **v0.1（数据底座阶段）**：只做可靠的存储与读取，尚未接入具体的 AI 生成流程。

### 数据模型

```
User
 ├─ StudentProfile      学生档案（每个用户一条）
 ├─ KnowledgeMastery    知识点掌握度（userId + knowledgePointId 唯一）
 ├─ StudentMemory       长期记忆（偏好 / 薄弱 / 优势 / 目标 / 习惯 / 情境 / 观察）
 └─ MistakeRecord       典型错误（可选关联 Course / KnowledgePoint）
KnowledgePoint           知识点（subject + name 唯一，支持简单父子层级）
```

### 数据保存在哪里

与现有业务完全一致：Prisma + SQLite，数据库文件由 `DATABASE_URL` 决定
（本地 `file:./dev.db`，生产 `file:/www/wwwroot/AILINES-AI/data/production.db`）。
本次改动只新增表与索引，不改动、不删除任何既有表与数据。

### 统一入口

所有未来 AI 功能都应该通过服务层了解学生，而不是自己拼 SQL：

```ts
import { getStudentBrain, getStudentBrainPromptContext } from '@/lib/student-brain';

const brain = await getStudentBrain(userId);          // 结构化数据
const context = await getStudentBrainPromptContext(userId); // 可直接注入 prompt 的文本
```

`getStudentBrain()` 返回 `{ profile, memories, strengths, weaknesses, knowledgeMastery, recentMistakes, stats }`，
数据量由 `lib/student-brain/limits.ts` 的 `STUDENT_BRAIN_LIMITS` 统一限制（记忆 20 条、优势/薄弱各 8 条、
最近知识点 20 条、最近错题 10 条），**不会返回无限量数据**。

### 服务层结构

| 文件 | 职责 |
| --- | --- |
| `lib/student-brain/index.ts` | 统一入口 `getStudentBrain()` / `getStudentBrainPromptContext()` |
| `lib/student-brain/profile.ts` | 档案读取与更新 |
| `lib/student-brain/memory.ts` | 长期记忆写入（含去重合并） |
| `lib/student-brain/mastery.ts` | 知识掌握度更新 |
| `lib/student-brain/mistakes.ts` | 典型错误记录 |
| `lib/student-brain/knowledge.ts` | 知识点识别（find-or-create） |
| `lib/student-brain/context.ts` | 快照组装 + AI 上下文生成（纯函数） |
| `lib/student-brain/masteryScore.ts` | 掌握度算法（纯函数） |
| `lib/student-brain/limits.ts` | 数值边界与数量上限 |

### API

所有接口都只认服务端会话身份（`ailines_session` cookie），**客户端传入的任何 `userId` 都会被忽略**。

| 方法与路径 | 说明 |
| --- | --- |
| `GET /api/student-brain` | 读取当前登录用户的 Student Brain |
| `POST /api/student-brain/profile` | 更新档案（首次调用自动创建，`null` 表示清空字段） |
| `POST /api/student-brain/memory` | 新增长期记忆（重复内容自动合并） |
| `POST /api/student-brain/mastery` | 上报一次学习结果，更新掌握度 |
| `POST /api/student-brain/mistakes` | 记录一条典型错误 |

```bash
# 读取（需要登录 cookie）
curl -b "ailines_session=<token>" http://localhost:3000/api/student-brain

# 更新档案
curl -b "ailines_session=<token>" -X POST http://localhost:3000/api/student-brain/profile \
  -H 'Content-Type: application/json' \
  -d '{"currentGoal":"学会 Python Web 开发","preferredExplanationStyle":"多用现实案例","dailyStudyMinutes":45}'

# 上报一次学习结果
curl -b "ailines_session=<token>" -X POST http://localhost:3000/api/student-brain/mastery \
  -H 'Content-Type: application/json' \
  -d '{"subject":"Python","name":"变量","result":"correct","confidence":0.8}'

# 新增长期记忆
curl -b "ailines_session=<token>" -X POST http://localhost:3000/api/student-brain/memory \
  -H 'Content-Type: application/json' \
  -d '{"content":"用户理解抽象概念时更适合使用现实案例","type":"preference","importance":7}'
```

### masteryScore 算法（0-100）

简单、稳定、可解释，不做任何机器学习：

```
factor = 0.5 + 0.5 × confidence(本次判定可信度)
答对：Δ = +max(1, round(20 × (1 − score/100) × factor))     # 越接近满分，增幅越小
答错：Δ = −max(1, round(12 × (0.5 + score/200) × factor))   # 越熟练，出错扣得越多
```

- 分数永远夹在 `0-100`，连续答对最多到 100，连续答错最低到 0。
- 同时维护 `exposureCount / correctCount / incorrectCount / lastStudiedAt / lastEvaluatedAt`。
- 存储字段 `confidence`（0-1）是历史正确率的指数移动平均，学习率 0.2。
- 分级：`0-20 几乎不会 / 21-40 较弱 / 41-60 一般 / 61-80 较熟练 / 81-100 掌握良好`。

### 数据库迁移

```bash
npx prisma generate
npx prisma migrate dev      # 本次新增 prisma/migrations/*_add_student_brain
```

迁移为纯新增（只有 `CREATE TABLE` / `CREATE INDEX`），不使用 destructive migration。

### 测试

```bash
npm test   # 包含 Student Brain 纯逻辑测试 + 真实 SQLite 集成测试
```

集成测试会在临时目录里执行 `prisma migrate deploy` 建库，覆盖掌握度 0-100 边界、
答对上升 / 答错下降、重复记忆不重复插入、`getStudentBrain` 数量限制、多用户数据隔离。

### 匿名用户

v0.1 只支持正式登录用户。`StudentProfile.anonymousId` 为预留字段，
未来「匿名用户 → 注册 → 合并到正式账号」时，可扩展 `lib/auth/attachAnonymousDataToUser.ts` 完成迁移。

### 下一阶段

- 课程生成时读取 Student Brain，按学生已有掌握度调整难度与讲解方式。
- AI Tutor / 学习聊天注入 `getStudentBrainPromptContext()`，实现「记得住学生」的长期陪伴。
- 掌握度与错题自动回流：由学习卡作答、AI 问答结果驱动 `updateKnowledgeMastery()`。

