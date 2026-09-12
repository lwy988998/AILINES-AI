/**
 * Student Brain v0.1 — 领域类型与取值校验。
 *
 * 纯类型 / 纯函数，不依赖数据库。数据库里 type / result 等字段以 String 存储
 * （SQLite 不支持 Prisma enum），在这里统一收敛为字面量联合类型。
 */

/** StudentMemory.type 的合法取值。 */
export const STUDENT_MEMORY_TYPES = [
  'preference',
  'weakness',
  'strength',
  'goal',
  'habit',
  'context',
  'observation',
] as const;

export type StudentMemoryType = (typeof STUDENT_MEMORY_TYPES)[number];

export const STUDENT_MEMORY_TYPE_LABELS: Record<StudentMemoryType, string> = {
  preference: '学习偏好',
  weakness: '薄弱点',
  strength: '优势',
  goal: '目标',
  habit: '习惯',
  context: '当前情境',
  observation: '观察',
};

export function isStudentMemoryType(value: unknown): value is StudentMemoryType {
  return typeof value === 'string' && (STUDENT_MEMORY_TYPES as readonly string[]).includes(value);
}

/** 一次学习结果的判定：正确 / 错误。 */
export type MasteryResult = 'correct' | 'incorrect';

export function isMasteryResult(value: unknown): value is MasteryResult {
  return value === 'correct' || value === 'incorrect';
}

/** 掌握度分级：unknown 表示尚未产生任何学习记录。 */
export type MasteryLevel = 'unknown' | 'almost_none' | 'weak' | 'average' | 'proficient' | 'mastered';

export const MASTERY_LEVEL_LABELS: Record<MasteryLevel, string> = {
  unknown: '暂无记录',
  almost_none: '几乎不会',
  weak: '较弱',
  average: '一般',
  proficient: '较熟练',
  mastered: '掌握良好',
};

/** 知识点引用：既支持「已存在 id」，也支持按 subject + name 现场识别。 */
export type KnowledgePointInput = {
  subject: string;
  name: string;
  description?: string;
  parentId?: string;
};
