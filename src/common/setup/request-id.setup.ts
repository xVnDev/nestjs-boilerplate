import type { INestApplication } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { TracerService } from '@nestjs/observe';
import { requestIdMiddleware } from '../middleware/request-id.middleware.js';

/**
 * The trace id Observe gives each request, when the app reports to it.
 *
 * Observe writes that id into every log line of the request, so the
 * `x-request-id` the client receives is the one to quote in a report. An app
 * that is not linked has no tracer, and the middleware mints the id itself.
 */
function traceIdProvider(
  app: INestApplication,
): (() => string | null) | undefined {
  try {
    // Resolve through ModuleRef: `app.get()` goes through NestFactory's
    // exception zone, which logs and exits instead of throwing when the
    // optional Observe module is not registered.
    const tracer = app.get(ModuleRef).get(TracerService, { strict: false });

    return () => tracer.currentTraceId();
  } catch {
    return undefined;
  }
}

/** Registers the middleware that assigns every request its `x-request-id`. */
export function setupRequestId(app: INestApplication): void {
  app.use(requestIdMiddleware(traceIdProvider(app)));
}
