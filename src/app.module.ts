/**
 * @file Root application module wiring config, observe and health modules.
 */

import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { createObserveModule } from '@nestjs/observe';
import { HealthModule } from './modules/health/health.module.js';
import { AlertsModule } from './modules/alerts/alerts.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { RoleSeederModule } from './modules/auth/infrastructure/seed/role.seeder.module.js';
import { MailModule } from './modules/mail/mail.module.js';
import { SecurityModule } from './modules/security/security.module.js';
import { DeviceValidationGuard } from './modules/security/interfaces/guards/device-validation.guard.js';
import { UserModule } from './modules/user/user.module.js';
import { ConfigModule } from './common/config/config.module.js';
import { PersistenceModule } from './modules/shared/infrastructure/persistence/persistence.module.js';
import { CacheModule } from './modules/shared/infrastructure/cache/cache.module.js';
import { QueueModule } from './modules/shared/infrastructure/queue/queue.module.js';
import { HttpClientModule } from './modules/shared/infrastructure/http/http-client.module.js';
import { ThrottlerModule } from './modules/shared/infrastructure/throttler/throttler.module.js';
import { SlidingWindowRateLimitModule } from './modules/shared/infrastructure/rate-limit/rate-limit.module.js';
import { ResilienceModule } from './modules/shared/infrastructure/resilience/resilience.module.js';
import { LoggerModule } from './common/logger/logger.module.js';
import { MetricsModule } from './common/metrics/metrics.module.js';
import { observeConfig } from './common/config/observe.config.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ConfigModule,
    PersistenceModule,
    CacheModule,
    QueueModule,
    HttpClientModule,
    ThrottlerModule,
    SlidingWindowRateLimitModule,
    ResilienceModule,
    LoggerModule,
    MetricsModule,
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ObserveModule.forRootAsync(observeConfig.asProvider()),
    HealthModule,
    AlertsModule,
    AuthModule,
    RoleSeederModule,
    MailModule,
    SecurityModule,
    UserModule,
  ],
  providers: [
    // Device binding: validate `did` claim against registered devices on
    // every authenticated request (unregistered/revoked device -> 401).
    { provide: APP_GUARD, useClass: DeviceValidationGuard },
  ],
})
/**
 * Root application module.
 */
export class AppModule {}
