import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CorsConfig } from '../../config/index.js';

/**
 * Applies the CORS policy configured in `src/config/cors.config.ts`.
 *
 * The middleware answers preflight requests and adds the CORS headers to every
 * response; nothing is applied when `CORS_ENABLED=false`, so the app answers
 * without them.
 */
export function setupCors(app: INestApplication): void {
  const { enabled, ...options } = app
    .get(ConfigService)
    .getOrThrow<CorsConfig>('cors');

  if (enabled) app.enableCors(options);
}
