/**
 * Student Brain v0.1 — 身份与文本入参的通用校验（纯函数）。
 *
 * 服务层的写入口都必须先经过这里：
 *   - userId 只能来自服务端认证结果，绝不接受客户端任意传入；
 *   - 文本一律 trim + 限制长度后再入库。
 */

import {
  MAX_KNOWLEDGE_POINT_NAME_LENGTH,
  MAX_MISTAKE_TEXT_LENGTH,
  MAX_PROFILE_SUMMARY_LENGTH,
  MAX_PROFILE_TEXT_LENGTH,
  MAX_SUBJECT_LENGTH,
  MAX_DAILY_STUDY_MINUTES,
} from '@/lib/student-brain/limits';
import { StudentBrainValidationError } from '@/lib/student-brain/errors';

/** 校验并返回 userId（来自服务端会话，不接受客户端直接指定）。 */
export function requireUserId(userId: unknown): string {
  if (typeof userId !== 'string' || !userId.trim()) {
    throw new StudentBrainValidationError('缺少用户身份，无法访问学习档案。');
  }
  return userId.trim();
}

/** 可选文本：空字符串 / 纯空白归一为 null。 */
export function normalizeOptionalText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

/** 可选文本 + 长度上限。 */
export function normalizeOptionalTextWithLimit(value: unknown, maxLength: number): string | null {
  const normalized = normalizeOptionalText(value);
  return normalized ? normalized.slice(0, maxLength) : null;
}

/** 档案文本字段。 */
export function normalizeProfileText(value: unknown): string | null {
  return normalizeOptionalTextWithLimit(value, MAX_PROFILE_TEXT_LENGTH);
}

/** 档案摘要字段（上限更长）。 */
export function normalizeProfileSummary(value: unknown): string | null {
  return normalizeOptionalTextWithLimit(value, MAX_PROFILE_SUMMARY_LENGTH);
}

/** 错题文本字段。 */
export function normalizeMistakeText(value: unknown): string | null {
  return normalizeOptionalTextWithLimit(value, MAX_MISTAKE_TEXT_LENGTH);
}

/** 学科名。 */
export function normalizeSubject(value: unknown): string | null {
  return normalizeOptionalTextWithLimit(value, MAX_SUBJECT_LENGTH);
}

/** 知识点名称。 */
export function normalizeKnowledgePointName(value: unknown): string | null {
  return normalizeOptionalTextWithLimit(value, MAX_KNOWLEDGE_POINT_NAME_LENGTH);
}

/**
 * 可选数值入参：未提供（undefined / null / 空串）返回 undefined；
 * 提供了但不是合法数字则直接报错，避免把脏数据 clamp 成默认值。
 */
export function normalizeOptionalNumber(value: unknown, field: string): number | undefined {
  if (value === undefined || value === null || value === '') return undefined;

  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) {
    throw new StudentBrainValidationError(`${field} 需为数字。`);
  }
  return parsed;
}

/**
 * 每日学习时长（分钟）：允许 1 ~ 1440 的整数，null 表示清空。
 * 传入非数字 / 越界值直接报错，避免把脏数据写进「长期档案」。
 */
export function normalizeDailyStudyMinutes(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;

  const parsed = typeof value === 'number' ? value : Number.parseInt(String(value), 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > MAX_DAILY_STUDY_MINUTES) {
    throw new StudentBrainValidationError(`每日学习时长需为 1-${MAX_DAILY_STUDY_MINUTES} 之间的整数分钟。`);
  }
  return parsed;
}
