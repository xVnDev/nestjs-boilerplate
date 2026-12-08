import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule, ObserveInstrument } from './app.module.js';
import { AppLogger } from './common/logging/index.js';
import { setupOpenApi } from './common/setup/index.js';
import { securityHeadersConfig, type AppConfig } from './config/index.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
    bufferLogs: true,
  });
  app.useLogger(app.get(AppLogger));

  const appConfig = app.get(ConfigService).getOrThrow<AppConfig>('app');
  if (appConfig.shutdownHooks) app.enableShutdownHooks();

  app.useSecurityHeaders(securityHeadersConfig);
  setupOpenApi(app);
  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
