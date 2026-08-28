// AILINES AI — generatePlanWithAI 测试（mock fetch）
// 覆盖：JSON 解析失败后快速进入带修正后缀的重试路径并成功、
//       全部 provider 失败抛出明确可重试的 GeneratePlanError、
//       首次生成即成功。
import test from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { unlink } from 'node:fs/promises';

register(new URL('./alias-loader.mjs', import.meta.url));

const { GeneratePlanError, generatePlanWithAI } = await import('../lib/ai/generatePlan.ts');

const ENV_KEYS = ['AI_BASE_URL', 'AI_API_KEY', 'AI_MODEL', 'AI_PROVIDER', 'AI_BASE_URL_FALLBACK', 'AI_API_KEY_FALLBACK', 'AI_MODEL_FALLBACK', 'AI_PROVIDER_FALLBACK', 'AI_TIMEOUT_MS'];

let portCounter = 5300;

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

const validPlan = {
  inferredDomain: 'programming',
  learnerGoal: 'nextjs 全栈开发入门',
  courseTitle: 'Next.js 全栈开发入门课',
  title: 'Next.js 全栈开发入门课',
  goal: 'nextjs 全栈开发入门',
  durationWeeks: 6,
  summary: '这门课围绕nextjs全栈开发入门目标拆成六个阶段：环境搭建、组件页面、接口交互、数据库、认证与部署，每阶段都有可检查的练习和产出。',
  courseIntro: '先建立全局认知：前端页面、服务端接口和数据库如何协作，再逐阶段练习并产出可运行的项目。',
  audience: '会一点 HTML/CSS/JavaScript 的初学者',
  prerequisites: ['HTML', 'CSS', 'JavaScript 基础'],
  outcome: '完成一个可上线的全栈项目并说明每一步的实现。',
  learningOutcomes: ['能独立创建 Next.js 项目', '能实现页面与服务端交互', '能完成部署上线'],
  phases: [
    { name: '第一阶段：环境搭建', durationWeeks: 1, objective: '跑通开发环境', description: '安装 Node 和脚手架，创建第一个 Next.js 项目并本地运行，完成环境配置检查。', topics: ['create-next-app 初始化', '项目目录结构'], tasks: ['初始化项目并运行', '记录启动日志'], output: '一个可运行的项目仓库', checkpoint: '项目能在本地启动并展示首页', practice: '创建两个页面并互相跳转', commonMistakes: ['直接跳过环境检查'] },
    { name: '第二阶段：组件与页面', durationWeeks: 1, objective: '搭出可交互页面', description: '用组件拆分页面结构，接入 Tailwind 样式，完成表单输入与列表展示，练习状态管理。', topics: ['组件拆分', '表单与列表'], tasks: ['实现一个带表单的页面', '完成组件复用练习'], output: '一套可复用页面组件', checkpoint: '能新增页面并复用组件', practice: '做三个不同布局的页面', commonMistakes: ['把所有逻辑写在一个文件里'] },
    { name: '第三阶段：接口与 Server Actions', durationWeeks: 1, objective: '实现前后端交互', description: '编写 Route Handler 和 Server Actions，处理请求校验与错误返回，完成数据读取与提交练习。', topics: ['Route Handler', 'Server Actions'], tasks: ['实现两个服务端接口', '完成表单提交联调'], output: '两个可测试的服务端接口', checkpoint: '页面能调用接口并展示结果', practice: '实现一个数据提交与回显功能', commonMistakes: ['在客户端暴露密钥'] },
    { name: '第四阶段：数据库建模', durationWeeks: 1, objective: '建立数据层', description: '用 Prisma 定义数据模型并迁移，完成增删改查练习，理解表关系与查询写法。', topics: ['Prisma 模型', '迁移与查询'], tasks: ['设计核心表结构', '完成 CRUD 练习'], output: '一套 Prisma schema 与 CRUD 代码', checkpoint: '能创建、读取并更新业务数据', practice: '实现一个带关联查询的功能', commonMistakes: ['忘记迁移导致字段不同步'] },
    { name: '第五阶段：认证与权限', durationWeeks: 1, objective: '保护用户数据', description: '实现注册登录、会话管理与权限校验，完成受保护页面练习并验证数据隔离。', topics: ['注册登录', '会话与权限'], tasks: ['实现登录流程', '完成权限校验练习'], output: '登录后可访问的个人功能', checkpoint: '未登录用户无法访问受保护数据', practice: '实现一个仅登录可见的页面', commonMistakes: ['权限校验只做前端'] },
    { name: '第六阶段：部署上线', durationWeeks: 1, objective: '发布到生产', description: '配置环境变量，完成生产构建与部署，学习日志查看与错误排查，完成线上验证练习。', topics: ['环境变量', '生产部署'], tasks: ['完成生产构建', '部署并线上验证'], output: '一个线上可访问的全栈项目', checkpoint: '生产地址可打开且核心流程能跑通', practice: '部署后检查日志与监控', commonMistakes: ['把密钥写进代码仓库'] },
  ],
  resources: [],
  projects: [
    { name: '全栈作品集项目', difficulty: '入门', estimatedHours: 8, output: '一个可部署的全栈项目', acceptanceCriteria: ['能注册登录', '能增删改查数据', '能线上访问'] },
  ],
};

function planCacheFilePath(goal) {
  const key = createHash('sha256').update(`deep:${goal.trim().replace(/\s+/g, ' ').toLowerCase()}`).digest('hex');
  return path.join(process.cwd(), 'data', 'ai-plan-cache', `${key}.json`);
}

async function cleanupPlanCache(goal) {
  try {
    await unlink(planCacheFilePath(goal));
  } catch {
    // 文件不存在则忽略
  }
}

test('JSON 解析失败：自动进入带修正后缀的重试路径并成功', async () => {
  resetEnv();
  setEnv();
  const goal = 'nextjs 全栈开发入门';
  const { calls, restore } = installFetch((record, index) => {
    if (index === 1) return mockChatResponse('很抱歉，输出被截断且不是合法 JSON，以下是一段说明文字……');
    return mockChatResponse(JSON.stringify(validPlan));
  });
  try {
    const plan = await generatePlanWithAI(goal, 'deep', { bypassCache: true });
    assert.ok(plan.title.includes('Next.js'));
    assert.equal(calls.length, 2, '解析失败后必须发起第二次带修正后缀的请求');
  } finally {
    await cleanupPlanCache(goal);
    restore();
    resetEnv();
  }
});

test('首次生成即成功：只调用一次 provider', async () => {
  resetEnv();
  setEnv();
  const goal = 'nextjs 全栈开发入门';
  const { calls, restore } = installFetch(() => mockChatResponse(JSON.stringify(validPlan)));
  try {
    const plan = await generatePlanWithAI(goal, 'deep', { bypassCache: true });
    assert.ok(plan.phases.length >= 4);
    assert.equal(calls.length, 1);
  } finally {
    await cleanupPlanCache(goal);
    restore();
    resetEnv();
  }
});

test('全部 provider 失败：抛出明确可重试的 GeneratePlanError', async () => {
  resetEnv();
  setEnv({ fallback: true });
  const goal = 'nextjs 全栈开发入门';
  const { calls, restore } = installFetch(() => new Response('{"error":"down"}', { status: 503 }));
  try {
    await assert.rejects(
      generatePlanWithAI(goal, 'deep', { bypassCache: true }),
      (error) => error instanceof GeneratePlanError && error.status === 502,
    );
    assert.equal(calls.length, 2, 'primary 与 fallback 各尝试一次');
  } finally {
    restore();
    resetEnv();
  }
});
