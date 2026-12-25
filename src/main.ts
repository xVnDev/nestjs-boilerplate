import { ConsoleLogger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import {
  setupCsrf,
  setupCors,
  setupOpenApi,
  setupRequestId,
} from './common/setup/index.js';
import { loggerConfig, securityHeadersConfig } from './config/index.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    logger: new ConsoleLogger(loggerConfig),
    bufferLogs: true,
  });
  app.useSecurityHeaders(securityHeadersConfig);
  setupRequestId(app);
  setupCors(app);
  setupCsrf(app);
  await setupOpenApi(app);
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
