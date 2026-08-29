/**
 * Unified structured logger for AILINES-AI.
 *
 * Zero-dependency, works on both server and client (no node-only imports here;
 * request-scoped context lives in ./log-context which is server-only).
 *
 * - Leveled: debug < info < warn < error, gated by LOG_LEVEL env.
 * - Structured: JSON lines in production (LOG_JSON=true or NODE_ENV=production),
 *   human-readable in dev.
 * - Redacts sensitive fields (apiKey, authorization, password, tokens, cookies).
 * - Truncates long strings so prompts/payloads never flood logs.
 * - Auto-attaches a requestId when a request context is active (set up by
 *   lib/log-context.ts via setRequestIdProvider).
 */

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export type LogContext = Record<string, unknown>;

const LOG_LEVELS: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const SENSITIVE_KEY_PATTERN =
  /(api[_-]?key|authorization|password|passwd|secret|token|cookie|set-cookie|session[_-]?id|credential)/i;

const MAX_STRING_LENGTH = 2000;
const MAX_CONTEXT_KEYS = 64;
const MAX_REDACT_DEPTH = 5;

export function getConfiguredLogLevel(): LogLevel {
  const configured = (process.env.LOG_LEVEL || '').toLowerCase();
  if (configured === 'debug' || configured === 'info' || configured === 'warn' || configured === 'error') {
    return configured;
  }
  return process.env.NODE_ENV === 'production' ? 'info' : 'debug';
}

export function isJsonOutput(): boolean {
  if (process.env.LOG_JSON === '1' || process.env.LOG_JSON === 'true') return true;
  if (process.env.LOG_JSON === '0' || process.env.LOG_JSON === 'false') return false;
  return process.env.NODE_ENV === 'production';
}

/** Recursively redact sensitive keys and truncate oversized strings. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > MAX_REDACT_DEPTH) return '[depth-exceeded]';

  if (typeof value === 'string') {
    if (value.length > MAX_STRING_LENGTH) {
      return `${value.slice(0, MAX_STRING_LENGTH)}…[truncated ${value.length - MAX_STRING_LENGTH} chars]`;
    }
    return value;
  }

  if (Array.isArray(value)) {
    if (value.length > 100) {
      return [...value.slice(0, 100).map((item) => redact(item, depth + 1)), `…[+${value.length - 100} items]`];
    }
    return value.map((item) => redact(item, depth + 1));
  }

  if (value && typeof value === 'object') {
    const source = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    const keys = Object.keys(source).slice(0, MAX_CONTEXT_KEYS);
    for (const key of keys) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = '[redacted]';
      } else {
        out[key] = redact(source[key], depth + 1);
      }
    }
    return out;
  }

  return value;
}

export function toLogError(error: unknown): LogContext {
  if (error instanceof Error) {
    return redact({
      name: error.name,
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 6).join('\n'),
    }) as LogContext;
  }
  return redact({ message: String(error) }) as LogContext;
}

export type RequestIdProvider = () => string | undefined;

let requestIdProvider: RequestIdProvider | undefined;

/** Registered by lib/log-context.ts (server-only) so log lines carry a requestId. */
export function setRequestIdProvider(provider: RequestIdProvider | undefined) {
  requestIdProvider = provider;
}

export function getActiveRequestId(): string | undefined {
  return requestIdProvider?.();
}

export class Logger {
  readonly scope: string;

  constructor(scope: string) {
    this.scope = scope;
  }

  private write(level: LogLevel, message: string, context?: unknown) {
    if (LOG_LEVELS[level] < LOG_LEVELS[getConfiguredLogLevel()]) return;

    const entry: Record<string, unknown> = {
      time: new Date().toISOString(),
      level,
      scope: this.scope,
      message,
    };

    const requestId = getActiveRequestId();
    if (requestId) entry.requestId = requestId;

    const normalizedContext = normalizeContext(context);
    if (normalizedContext && Object.keys(normalizedContext).length > 0) {
      entry.context = redact(normalizedContext);
    }

    if (isJsonOutput()) {
      const line = JSON.stringify(entry);
      if (level === 'error') {
        console.error(line);
      } else if (level === 'warn') {
        console.warn(line);
      } else {
        console.log(line);
      }
      return;
    }

    const contextText = entry.context ? ` ${JSON.stringify(entry.context)}` : '';
    const line = `${entry.time} [${level.toUpperCase()}] ${this.scope}${requestId ? ` req=${requestId}` : ''}: ${message}${contextText}`;
    if (level === 'error') {
      console.error(line);
    } else if (level === 'warn') {
      console.warn(line);
    } else {
      console.log(line);
    }
  }

  debug(message: string, context?: unknown) {
    this.write('debug', message, context);
  }

  info(message: string, context?: unknown) {
    this.write('info', message, context);
  }

  warn(message: string, context?: unknown) {
    this.write('warn', message, context);
  }

  error(message: string, context?: unknown) {
    this.write('error', message, context);
  }
}

/**
 * Coerce any context value into a redactable structured record:
 * Errors -> name/message/stack; primitives/strings -> { value }; objects pass through.
 */
function normalizeContext(context: unknown): LogContext | undefined {
  if (context === undefined || context === null) return undefined;

  if (context instanceof Error) {
    return {
      name: context.name,
      message: context.message,
      stack: context.stack?.split('\n').slice(0, 6).join('\n'),
    };
  }

  if (typeof context === 'object') {
    return context as LogContext;
  }

  return { value: context };
}

/** Create a scoped logger, e.g. createLogger('ai') / createLogger('course'). */
export function createLogger(scope: string): Logger {
  return new Logger(scope);
}

/** Default app-wide logger. */
export const log = createLogger('app');

/**
 * Time a promise and log start/success/failure with durationMs.
 * ctx is logged as-is on every line; errors are auto-converted via toLogError.
 */
export async function timed<T>(
  logger: Logger,
  label: string,
  ctx: LogContext | (() => LogContext),
  fn: () => Promise<T>,
): Promise<T> {
  const context = typeof ctx === 'function' ? ctx() : ctx;
  const startedAt = Date.now();
  logger.debug(`${label} started`, context);

  try {
    const result = await fn();
    logger.info(`${label} completed`, { ...context, durationMs: Date.now() - startedAt });
    return result;
  } catch (error) {
    logger.error(`${label} failed`, { ...context, durationMs: Date.now() - startedAt, error: toLogError(error) });
    throw error;
  }
}

/** Generate a short unique id for a request when none is supplied. */
export function generateShortId(): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${Date.now().toString(36)}${random}`;
}
