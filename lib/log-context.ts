/**
 * Server-only request logging context for Next.js App Router route handlers.
 *
 * - `withRequestLogging(handler)` wraps a route handler: it creates/reads a
 *   requestId (x-request-id / x-vercel-id header or generated), stores it in
 *   AsyncLocalStorage, logs request start / end / error with status + duration,
 *   and registers the requestId provider so every lib/log.ts line in the same
 *   request automatically carries that requestId.
 *
 * Usage in route files:
 *   import { withRequestLogging } from '@/lib/log-context';
 *   export const POST = withRequestLogging(async (request: NextRequest) => { ... });
 *
 * This file MUST only be imported from server code (route handlers / server libs).
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { NextRequest } from 'next/server';
import { createLogger, generateShortId, setRequestIdProvider, toLogError } from './log';

type RequestContext = {
  requestId: string;
  startedAt: number;
};

const storage = new AsyncLocalStorage<RequestContext>();

// Make every log line in this request carry the requestId.
setRequestIdProvider(() => storage.getStore()?.requestId);

const httpLogger = createLogger('http');

export function getRequestContext(): RequestContext | undefined {
  return storage.getStore();
}

export function getRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}

// Generic context so strict-mode handlers that destructure the route params
// (e.g. DELETE with { params }) keep their typed signature; single-param
// handlers fall back to TContext = unknown and remain assignable.
type RouteHandler<TContext = unknown> = (request: NextRequest, context: TContext) => Promise<Response> | Response;

export function withRequestLogging<TContext = unknown>(handler: RouteHandler<TContext>): RouteHandler<TContext> {
  return async (request, context) => {
    const incoming = request.headers.get('x-request-id') || request.headers.get('x-vercel-id') || undefined;
    const requestId = incoming || generateShortId();
    const startedAt = Date.now();
    const method = request.method;
    const path = request.nextUrl?.pathname ?? '?';

    return storage.run({ requestId, startedAt }, async () => {
      httpLogger.info('request start', { method, path });

      try {
        const response = await handler(request, context);
        httpLogger.info('request end', {
          method,
          path,
          status: response.status,
          durationMs: Date.now() - startedAt,
        });
        return response;
      } catch (error) {
        httpLogger.error('request error', {
          method,
          path,
          durationMs: Date.now() - startedAt,
          error: toLogError(error),
        });
        throw error;
      }
    });
  };
}
