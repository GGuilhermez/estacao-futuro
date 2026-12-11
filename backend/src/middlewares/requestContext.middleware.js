import { randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { env } from '../config/env.js';

const requestContext = new AsyncLocalStorage();

export function withRequestContext(request, response, next) {
  const requestId = randomUUID();
  const endpoint = `${request.method} ${request.path}`;
  response.setHeader('X-Request-Id', requestId);
  requestContext.run({ requestId, endpoint }, next);
}

export function logPrismaQueryFailure(error, { model, operation }) {
  if (env.nodeEnv !== 'development') return;
  if (error?.statusCode) return;
  const context = requestContext.getStore();
  console.error('[prisma.query.failed]', {
    requestId: context?.requestId || null,
    endpoint: context?.endpoint || null,
    operation,
    model,
    errorName: error?.name || 'Error',
    errorCode: error?.code || null,
    message: error?.message || 'Unknown database error',
    stack: error?.stack || null,
  });
}
