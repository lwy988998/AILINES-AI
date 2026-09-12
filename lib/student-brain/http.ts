/**
 * Student Brain v0.1 — API 路由共用工具。
 *
 * 只被 app/api/student-brain/** 的 route handler 使用（依赖 next/server），
 * 因此不通过 lib/student-brain/index.ts 对外导出，避免污染纯逻辑层。
 *
 * 这里同时提供一组「带类型的请求体读取器」：路由层不再使用 as 断言，
 * 类型不对的字段会直接返回 400，而不是被悄悄转成 null 覆盖掉用户数据。
 */

import { NextRequest, NextResponse } from 'next/server';
import { createLogger, toLogError } from '@/lib/log';
import { StudentBrainError } from '@/lib/student-brain/errors';

const logger = createLogger('api');

/** 未登录统一响应：学生档案属于私人数据，任何接口都必须先通过认证。 */
export function studentBrainUnauthorized(message = '请先登录后再访问学习档案。') {
  return NextResponse.json({ error: message }, { status: 401 });
}

/** 参数校验失败统一响应。 */
export function studentBrainBadRequest(message: string) {
  return NextResponse.json({ error: message }, { status: 400 });
}

/** 把服务层错误统一映射为 API 响应：校验问题 400，其余 500。 */
export function studentBrainErrorResponse(error: unknown, operation: string) {
  if (error instanceof StudentBrainError) {
    if (error.status >= 500) {
      logger.error(`${operation} failed`, { operation, error: toLogError(error) });
    } else {
      logger.warn(`${operation} rejected`, { operation, message: error.message });
    }
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  logger.error(`${operation} failed`, { operation, error: toLogError(error) });
  return NextResponse.json({ error: '学习档案操作失败，请稍后重试。' }, { status: 500 });
}

/** 解析 JSON 请求体：不是合法 JSON 返回 null，非对象返回空对象。 */
export async function readJsonBody(request: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) return {};
    return body as Record<string, unknown>;
  } catch {
    return null;
  }
}

/** 从 body 中安全读取嵌套对象（用于 knowledgePoint 这类子结构）。 */
export function readNestedRecord(body: Record<string, unknown>, key: string): Record<string, unknown> | undefined {
  const value = body[key];
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  return value as Record<string, unknown>;
}

/** 可选字段读取结果：value 为 undefined 表示「请求里没给，不要改动」。 */
type OptionalRead<T> = { ok: true; value?: T } | { ok: false; error: string };
/** 必填字段读取结果。 */
type RequiredRead<T> = { ok: true; value: T } | { ok: false; error: string };

function hasField(body: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

/** 可选文本：缺失 → undefined；null / 字符串 → 原值；其他类型 → 报错。 */
export function readOptionalText(body: Record<string, unknown>, key: string, label = key): OptionalRead<string | null> {
  if (!hasField(body, key)) return { ok: true };

  const value = body[key];
  if (value === null || typeof value === 'string') return { ok: true, value };
  return { ok: false, error: `${label} 需为字符串或 null。` };
}

/** 可选数值：缺失 / 空串 → undefined；null / 数字 / 数字字符串 → 原值；其他 → 报错。 */
export function readOptionalNumberLike(body: Record<string, unknown>, key: string, label = key): OptionalRead<number | string | null> {
  if (!hasField(body, key)) return { ok: true };

  const value = body[key];
  if (value === null) return { ok: true, value: null };
  if (typeof value === 'number') {
    return Number.isFinite(value) ? { ok: true, value } : { ok: false, error: `${label} 需为有效数字。` };
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return { ok: true };
    return Number.isFinite(Number(trimmed)) ? { ok: true, value: trimmed } : { ok: false, error: `${label} 需为有效数字。` };
  }
  return { ok: false, error: `${label} 需为数字。` };
}

/** 必填文本：必须是非空白字符串。 */
export function readRequiredText(body: Record<string, unknown>, key: string, label = key): RequiredRead<string> {
  const value = body[key];
  if (typeof value === 'string' && value.trim()) return { ok: true, value };
  return { ok: false, error: `${label}不能为空。` };
}
