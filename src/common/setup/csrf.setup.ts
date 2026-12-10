import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CsrfConfig } from '../../config/index.js';

/**
 * Enables the cross-site request forgery protection configured in
 * `src/config/csrf.config.ts`.
 *
 * The check runs before Nest middleware, body parsing, guards and route
 * handlers, so a state-changing request that a browser reports as cross-origin
 * is rejected with a `403` before it reaches a handler.
 */
export function setupCsrf(app: INestApplication): void {
  const { enabled, ...options } = app
    .get(ConfigService)
    .getOrThrow<CsrfConfig>('csrf');

  if (enabled) app.enableCsrfProtection(options);
}
