/**
 * Student Brain v0.1 — 记忆内容归一化与去重（纯函数）。
 *
 * 第一版不需要向量数据库：把内容压成「内容指纹」contentKey，
 * 用 userId + contentKey 的唯一索引挡住重复插入。
 *
 * 归一化规则（保守，避免把不同含义的记忆错误合并）：
 *   1. 折叠所有连续空白（含换行）为单个空格并 trim
 *   2. 去掉结尾的语气/句读符号
 *   3. 转小写（英文大小写不敏感）
 * 只做「完全一致 / 大小写与标点差异」的去重；
 * 语义相似（例如「正在学 Python」与「正在学 Python Web」）不合并。
 */

import { MAX_MEMORY_CONTENT_LENGTH } from '@/lib/student-brain/limits';

const WHITESPACE_RE = /\s+/g;
const TRAILING_PUNCTUATION_RE = /[。！？!?.,;；、：:）)】\]]+$/;

/** 保留可读性、只做长度与空白规整的展示文本。 */
export function sanitizeMemoryContent(content: string): string {
  return content.replace(WHITESPACE_RE, ' ').trim().slice(0, MAX_MEMORY_CONTENT_LENGTH);
}

/** 生成用于查重的归一化内容。 */
export function normalizeMemoryContent(content: string): string {
  const collapsed = content.replace(WHITESPACE_RE, ' ').trim();
  return collapsed.replace(TRAILING_PUNCTUATION_RE, '').trim().toLowerCase();
}

/** 入库用的内容指纹：归一化 + 长度上限。 */
export function toMemoryContentKey(content: string): string {
  return normalizeMemoryContent(content).slice(0, MAX_MEMORY_CONTENT_LENGTH);
}

/** 两条记忆内容是否视为重复。空内容永远不视为重复（由调用方负责校验非空）。 */
export function isDuplicateMemoryContent(left: string, right: string): boolean {
  const leftKey = toMemoryContentKey(left);
  if (!leftKey) return false;
  return leftKey === toMemoryContentKey(right);
}
