import { ConsoleLogger, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { TracerService } from '@nestjs/observe';
import { AppModule, ObserveInstrument } from './app.module.js';
import { requestIdMiddleware } from './common/middleware/request-id.middleware.js';
import { setupCsrf, setupCors, setupOpenApi } from './common/setup/index.js';
import { loggerConfig, securityHeadersConfig } from './config/index.js';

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
    const tracer = app.get(TracerService, { strict: false });

    return () => tracer.currentTraceId();
  } catch {
    return undefined;
  }
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    logger: new ConsoleLogger(loggerConfig),
    bufferLogs: true,
  });
  app.use(requestIdMiddleware(traceIdProvider(app)));
  app.useSecurityHeaders(securityHeadersConfig);
  setupCors(app);
  setupCsrf(app);
  setupOpenApi(app);
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
