/**
 * Student Brain v0.1 — 数值边界与数量上限。
 *
 * 纯常量 + 纯函数，不依赖数据库，方便被服务层与测试直接引用。
 * 所有对外返回的 Student Brain 数据都必须经过这里定义的 clamp / limit，
 * 保证任何 AI 调用方拿到的大小是可预期的。
 */

/** masteryScore 取值区间：0-100。 */
export const MASTERY_SCORE_MIN = 0;
export const MASTERY_SCORE_MAX = 100;

/** 掌握度分级阈值（score >= 60 视为「已掌握」，进入 strengths）。 */
export const MASTERY_STRENGTH_THRESHOLD = 60;

/** StudentMemory.importance 取值区间：1-10。 */
export const MEMORY_IMPORTANCE_MIN = 1;
export const MEMORY_IMPORTANCE_MAX = 10;
export const DEFAULT_MEMORY_IMPORTANCE = 5;

/** confidence 统一为 0-1 的浮点数。 */
export const DEFAULT_MEMORY_CONFIDENCE = 0.6;

/** 单条记忆内容最大长度（超长直接截断，避免把整段对话塞进长期记忆）。 */
export const MAX_MEMORY_CONTENT_LENGTH = 500;

/** 档案文本字段最大长度。 */
export const MAX_PROFILE_TEXT_LENGTH = 500;
export const MAX_PROFILE_SUMMARY_LENGTH = 1000;

/** 错题文本字段最大长度。 */
export const MAX_MISTAKE_TEXT_LENGTH = 2000;

/** 每日学习时长上限（分钟）：24 小时。 */
export const MAX_DAILY_STUDY_MINUTES = 24 * 60;

/** 知识点 subject / name 最大长度。 */
export const MAX_SUBJECT_LENGTH = 120;
export const MAX_KNOWLEDGE_POINT_NAME_LENGTH = 200;
export const MAX_KNOWLEDGE_POINT_DESCRIPTION_LENGTH = 1000;

/** 记忆来源标识最大长度。 */
export const MAX_MEMORY_SOURCE_LENGTH = 120;

/** 关系外键（cuid）最大长度。 */
export const MAX_ID_LENGTH = 64;

/**
 * 注入 AI prompt 的学生画像最大字符数。
 * 超出时按「节」从后往前裁剪（先丢典型错误、再丢近期学习…），保证结构完整，
 * 而不是把整段文本从中间切断。
 */
export const MAX_STUDENT_BRAIN_CONTEXT_LENGTH = 4000;

/** prompt 内单行文本上限：避免单条记忆或错题占满整个预算。 */
export const STUDENT_BRAIN_CONTEXT_LINE_LIMITS = {
  profile: 160,
  memory: 220,
  knowledge: 80,
  mistake: 120,
} as const;

/**
 * getStudentBrain() 每次返回的最大条数。
 * 统一放在这里，避免 API / 服务层各自硬编码，也便于测试断言。
 */
export const STUDENT_BRAIN_LIMITS = {
  /** 长期记忆（active，按 importance 优先） */
  memories: 20,
  /** 优势知识点（masteryScore 降序） */
  strengths: 8,
  /** 薄弱知识点（masteryScore 升序） */
  weaknesses: 8,
  /** 最近学习的知识点（lastStudiedAt 降序） */
  knowledgeMastery: 20,
  /** 最近错题 */
  recentMistakes: 10,
  /** 注入 AI prompt 时使用的更严格上限（context.ts） */
  contextMemories: 6,
  contextWeaknesses: 5,
  contextStrengths: 5,
  contextRecentKnowledge: 6,
  contextMistakes: 4,
} as const;

/** 兜底裁剪：NaN / Infinity 一律回落到 min。 */
export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** 掌握度取整并限制在 0-100。 */
export function clampMasteryScore(value: number): number {
  return Math.round(clampNumber(value, MASTERY_SCORE_MIN, MASTERY_SCORE_MAX));
}

/** 置信度限制在 0-1。 */
export function clampConfidence(value: number): number {
  return clampNumber(value, 0, 1);
}

/** 记忆重要度取整并限制在 1-10。 */
export function clampImportance(value: number): number {
  return Math.round(clampNumber(value, MEMORY_IMPORTANCE_MIN, MEMORY_IMPORTANCE_MAX));
}

/** 非负整数（用于 exposureCount / correctCount 等计数）。 */
export function clampCount(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.trunc(value));
}

/** 按上限截断数组，且不修改入参。 */
export function takeLimit<T>(items: readonly T[], limit: number): T[] {
  if (!Number.isFinite(limit) || limit <= 0) return [];
  return items.slice(0, Math.trunc(limit));
}
