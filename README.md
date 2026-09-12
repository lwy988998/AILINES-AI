# AILINES AI

AILINES AI 是面向普通用户与学生的 AI 学习规划助手。用户输入学习目标后，产品会生成学习路线、课程结构、开源资源与项目实战路径。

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

## 桌面开发

桌面壳默认打开本地 Next 服务：<http://localhost:3000>。

```bash
npm run dev
npm run desktop
```

如需连接其他部署地址，可以设置 `AILINES_DESKTOP_URL`。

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

