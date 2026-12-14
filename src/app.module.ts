import { CacheModule } from '@nestjs/cache-manager';
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConditionalModule, ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { HttpClientModule } from '@nestjs/http-client';
import { I18nModule } from '@nestjs/i18n';
import { MailModule } from '@nestjs/mail';
import { createObserveModule } from '@nestjs/observe';
import { ScheduleModule } from '@nestjs/schedule';
import { StorageModule } from '@nestjs/storage';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ZodSerializerInterceptor } from 'nestjs-zod';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { CacheThrottlerStorage } from './common/cache/cache-throttler.storage.js';
import { AppCacheModule } from './common/cache/cache.module.js';
import { I18nExceptionFilter } from './common/filters/i18n-exception.filter.js';
import { LocalizedZodValidationPipe } from './common/pipes/localized-zod-validation.pipe.js';
import { TimingInterceptor } from './common/interceptors/timing.interceptor.js';
import { AuthStackModule } from './modules/auth/auth-stack.module.js';
import {
  appConfig,
  authConfig,
  cacheConfig,
  corsConfig,
  csrfConfig,
  envValidationSchema,
  eventEmitterConfig,
  eventEmitterOptions,
  httpClientConfig,
  httpClientOptions,
  i18nConfig,
  i18nOptions,
  isQueueEnabled,
  isTypeormEnabled,
  loginAttemptsConfig,
  mailConfig,
  mailOptions,
  observeConfig,
  passwordPolicyConfig,
  queueConfig,
  scheduleConfig,
  scheduleOptions,
  securityEventsRetentionConfig,
  storageConfig,
  storageOptions,
  type ThrottlerConfig,
  throttlerConfig,
  typeormConfig,
} from './config/index.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

/** The object form of the throttler options, which is what the config returns. */
type ThrottlerOptionsObject = Extract<ThrottlerConfig, { throttlers: unknown }>;

const throttlerProvider = throttlerConfig.asProvider();

@Module({
  imports: [
    // Typed, validated configuration (app, events, queues, observe) available
    // app-wide.
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      expandVariables: true,
      load: [
        appConfig,
        authConfig,
        corsConfig,
        csrfConfig,
        eventEmitterConfig,
        httpClientConfig,
        i18nConfig,
        loginAttemptsConfig,
        mailConfig,
        passwordPolicyConfig,
        queueConfig,
        scheduleConfig,
        securityEventsRetentionConfig,
        storageConfig,
        observeConfig,
      ],
      validationSchema: envValidationSchema,
    }),
    // Cache shared app-wide, in-memory or Redis with `CACHE_REDIS_URL`:
    // inject `CACHE_MANAGER` or `Cache` to read and write entries. Entries
    // expire after `CACHE_TTL_MS`.
    CacheModule.registerAsync({ isGlobal: true, ...cacheConfig.asProvider() }),
    // Inject `CacheService` to load entries with single-flight protection:
    // concurrent misses for one key share a single factory call.
    AppCacheModule,
    // Per-client rate limits: `THROTTLE_LIMIT` requests per
    // `THROTTLE_TTL_MS` window, then a block for
    // `THROTTLE_BLOCK_DURATION_MS`. Counters live in the shared cache, so
    // several instances count together and a restart keeps the budget.
    // Override a route with `@Throttle()` and skip it with `@SkipThrottle()`.
    ThrottlerModule.forRootAsync({
      ...throttlerProvider,
      // The config token from `asProvider()`, plus the cache-backed storage.
      inject: [...throttlerProvider.inject, CacheThrottlerStorage],
      useFactory: (
        options: ThrottlerOptionsObject,
        storage: CacheThrottlerStorage,
      ): ThrottlerConfig => ({ ...options, storage }),
    }),
    // PostgreSQL through TypeORM: registered only with a reachable database, so
    // the app boots - and the tests run - until `DATABASE_ENABLED=true`.
    ConditionalModule.registerWhen(
      TypeOrmModule.forRootAsync(typeormConfig.asProvider()),
      isTypeormEnabled,
    ),
    // Translations, resolved per request from `?lang`, `x-lang` or
    // `Accept-Language`; catalogs live in `src/i18n/<locale>/*.json`.
    I18nModule.forRoot(i18nOptions()),
    // Mail delivery: inject `Mailer` and send a `Mailable` class. Development
    // writes `.eml` files to `MAIL_DIRECTORY` instead of sending them. Bodies
    // are HTML templates in `src/mail/templates`, wrapped in `layout.html`.
    MailModule.forRoot(mailOptions()),
    // Sign-in, sessions and permissions, registered under the same condition:
    // the auth stack stores sessions, refresh tokens and emailed tokens in
    // PostgreSQL. Once loaded it guards every route by default, so a handler
    // needs `@Can*()` or `@Public()`.
    ConditionalModule.registerWhen(AuthStackModule, isTypeormEnabled),
    // Files behind named disks: `StorageDisk` resolves to `private`,
    // `@InjectDisk('public')` to the public disk. Local in development, S3 in
    // production with `STORAGE_DRIVER=s3`.
    StorageModule.forRoot(storageOptions()),
    // In-process event bus: inject `EventEmitter2` and listen with `@OnEvent()`.
    EventEmitterModule.forRoot(eventEmitterOptions()),
    // BullMQ job queues: registered only with a reachable Redis, so the app
    // boots without one until `QUEUE_ENABLED=true`.
    ConditionalModule.registerWhen(
      BullModule.forRootAsync(queueConfig.asProvider()),
      isQueueEnabled,
    ),
    // Declarative tasks: annotate providers with `@Cron()`, `@Interval()` and
    // `@Timeout()`. Register the scheduler exactly once, in the root module.
    ScheduleModule.forRoot(scheduleOptions()),
    // Defaults for every outbound HTTP client (user agent, timeout, retries).
    // Feature modules register their own client with
    // `HttpClientModule.register({ baseUrl })` and inject `HttpClient`.
    HttpClientModule.forRoot(httpClientOptions()),
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com,
    // then run `npx @nestjs/observe link` to write your key pair into .env.
    ConditionalModule.registerWhen(
      ObserveModule.forRootAsync(observeConfig.asProvider()),
      (env) => !!env.OBSERVE_APP_KEY && !!env.OBSERVE_APP_SECRET,
    ),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Validate request data typed with a `createZodDto` class, answering the
    // translated `ApiError` envelope when a field is refused.
    { provide: APP_PIPE, useClass: LocalizedZodValidationPipe },
    // Answer every HTTP, authentication and throttler error with the same
    // envelope, in the language of the request.
    { provide: APP_FILTER, useClass: I18nExceptionFilter },
    // Split a request's time between the guards and the handler when it asks
    // with `x-authz-timing: 1`; a pass-through otherwise.
    { provide: APP_INTERCEPTOR, useClass: TimingInterceptor },
    // Serialize responses annotated with `@ZodSerializerDto`.
    { provide: APP_INTERCEPTOR, useClass: ZodSerializerInterceptor },
    // Count every request of a client and reject the ones over the limit.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule {}
