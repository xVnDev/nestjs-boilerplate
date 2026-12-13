import { z } from 'zod';
import { nodeEnvs } from './app.config.js';
import { loginAttemptsEnvSchema } from './login-attempts.config.js';
import { passwordPolicyEnvSchema } from './password-policy.config.js';
import { securityEventsRetentionEnvSchema } from './schedule.config.js';

/** A duration the authentication package accepts, such as `15m` or `7d`. */
const durationPattern = /^\d+(?:ms|s|m|h|d|w)$/;

/**
 * Schema for every environment variable the app reads. The same rules apply in
 * every environment: variables with a default are optional, and variables
 * outside this contract (PATH, HOME, CI, ...) are left untouched by the config
 * module.
 */
export const envValidationSchema = z.object({
  NODE_ENV: z.enum(nodeEnvs).default('development'),

  APP_NAME: z.string().default('nestjs-boilerplate'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  API_PREFIX: z.string().default('api'),
  CORS_ENABLED: z.stringbool().default(true),
  CORS_ORIGINS: z.string().default('*'),
  CORS_METHODS: z.string().default('GET,HEAD,PUT,PATCH,POST,DELETE'),
  CORS_ALLOWED_HEADERS: z.string().default(''),
  CORS_EXPOSED_HEADERS: z.string().default(''),
  CORS_CREDENTIALS: z.stringbool().default(false),
  CORS_MAX_AGE: z.coerce.number().int().min(0).default(86_400),
  SHUTDOWN_HOOKS: z.stringbool().default(true),

  CSRF_ENABLED: z.stringbool().default(true),
  CSRF_TRUSTED_ORIGINS: z.string().default(''),
  CSRF_EXCLUDE: z.string().default(''),

  THROTTLE_TTL_MS: z.coerce.number().int().positive().default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().positive().default(100),
  THROTTLE_BLOCK_DURATION_MS: z.coerce.number().int().min(0).default(60_000),
  THROTTLE_ACCOUNT_TTL_MS: z.coerce.number().int().positive().default(900_000),
  THROTTLE_ACCOUNT_LIMIT: z.coerce.number().int().positive().default(5),

  EVENT_EMITTER_WILDCARD: z.stringbool().default(true),
  EVENT_EMITTER_DELIMITER: z.string().min(1).default('.'),
  EVENT_EMITTER_MAX_LISTENERS: z.coerce.number().int().positive().default(20),
  EVENT_EMITTER_VERBOSE_MEMORY_LEAK: z.stringbool().default(true),

  CACHE_NAMESPACE: z.string().default('cache'),
  CACHE_TTL_MS: z.coerce.number().int().min(0).default(60_000),
  CACHE_REDIS_URL: z.union([z.url(), z.literal('')]).default(''),
  CACHE_REDIS_READ_URLS: z
    .string()
    .default('')
    .refine(
      (value) =>
        value
          .split(',')
          .map((url) => url.trim())
          .filter((url) => url.length > 0)
          .every((url) => z.url().safeParse(url).success),
      { message: 'Every CACHE_REDIS_READ_URLS entry must be a URL' },
    ),
  REDIS_URL: z.union([z.url(), z.literal('')]).default(''),

  DATABASE_ENABLED: z.stringbool().default(false),
  DATABASE_URL: z.union([z.url(), z.literal('')]).default(''),
  DATABASE_READ_URLS: z
    .string()
    .default('')
    .refine(
      (value) =>
        value
          .split(',')
          .map((url) => url.trim())
          .filter((url) => url.length > 0)
          .every((url) => z.url().safeParse(url).success),
      { message: 'Every DATABASE_READ_URLS entry must be a URL' },
    ),
  DATABASE_HOST: z.string().default('127.0.0.1'),
  DATABASE_PORT: z.coerce.number().int().min(1).max(65_535).default(5432),
  DATABASE_USERNAME: z.string().default('postgres'),
  DATABASE_PASSWORD: z.string().default('postgres'),
  DATABASE_NAME: z.string().default('nestjs_boilerplate'),
  DATABASE_SCHEMA: z.string().default('public'),
  DATABASE_SSL: z.stringbool().default(false),
  DATABASE_POOL_SIZE: z.coerce.number().int().positive().default(10),
  DATABASE_SYNCHRONIZE: z.stringbool().default(false),
  DATABASE_MIGRATIONS_RUN: z.stringbool().default(false),
  DATABASE_LOGGING: z.stringbool().default(false),
  DATABASE_RETRY_ATTEMPTS: z.coerce.number().int().positive().default(10),
  DATABASE_RETRY_DELAY_MS: z.coerce.number().int().min(0).default(3_000),

  QUEUE_ENABLED: z.stringbool().default(false),
  QUEUE_PREFIX: z.string().default('queue'),
  REDIS_HOST: z.string().default('127.0.0.1'),
  REDIS_PORT: z.coerce.number().int().min(1).max(65_535).default(6379),
  REDIS_USERNAME: z.string().default(''),
  REDIS_PASSWORD: z.string().default(''),
  REDIS_DB: z.coerce.number().int().min(0).default(0),
  REDIS_TLS: z.stringbool().default(false),
  QUEUE_JOB_ATTEMPTS: z.coerce.number().int().positive().default(3),
  QUEUE_JOB_BACKOFF_DELAY: z.coerce.number().int().positive().default(1_000),
  QUEUE_REMOVE_ON_COMPLETE: z.coerce.number().int().min(0).default(1_000),
  QUEUE_REMOVE_ON_FAIL: z.coerce.number().int().min(0).default(5_000),

  SCHEDULE_CRON_JOBS: z.stringbool().default(true),
  SCHEDULE_INTERVALS: z.stringbool().default(true),
  SCHEDULE_TIMEOUTS: z.stringbool().default(true),
  ...securityEventsRetentionEnvSchema,

  HTTP_CLIENT_USER_AGENT: z.string().default('nestjs-boilerplate'),
  HTTP_CLIENT_TIMEOUT_MS: z.coerce.number().int().min(0).default(10_000),
  HTTP_CLIENT_RETRY_ENABLED: z.stringbool().default(true),
  HTTP_CLIENT_RETRY_ATTEMPTS: z.coerce.number().int().positive().default(3),
  HTTP_CLIENT_RETRY_DELAY_MS: z.coerce.number().int().min(0).default(200),
  HTTP_CLIENT_RETRY_MAX_DELAY_MS: z.coerce
    .number()
    .int()
    .min(0)
    .default(30_000),

  I18N_DEFAULT_LOCALE: z.string().default('en'),
  I18N_SUPPORTED_LOCALES: z.string().default('en,vi,pl'),

  MAIL_TRANSPORT: z.enum(['file', 'log', 'smtp', 'resend']).default('file'),
  MAIL_FROM: z.string().default('nestjs-boilerplate <no-reply@example.com>'),
  MAIL_DIRECTORY: z.string().default('var/mail'),
  SMTP_URL: z.string().default(''),
  RESEND_API_KEY: z.string().default(''),
  MAIL_RETRY_ENABLED: z.stringbool().default(true),
  MAIL_RETRY_ATTEMPTS: z.coerce.number().int().positive().default(3),
  MAIL_RETRY_DELAY_MS: z.coerce.number().int().min(0).default(1_000),
  MAIL_RETRY_MAX_DELAY_MS: z.coerce.number().int().min(0).default(30_000),

  APP_URL: z.string().default('http://localhost:3000'),

  JWT_SECRET: z.string().default(''),
  AUTH_JWT_ISSUER: z.string().default(''),
  AUTH_JWT_AUDIENCE: z.string().default('nestjs-boilerplate'),
  AUTH_ACCESS_TOKEN_TTL: z.string().regex(durationPattern).default('15m'),
  AUTH_REFRESH_TOKEN_TTL: z.string().regex(durationPattern).default('30d'),
  AUTH_REFRESH_TOKEN_ABSOLUTE_TTL: z
    .string()
    .regex(durationPattern)
    .default('90d'),
  AUTH_SESSION_ABSOLUTE_TTL: z.string().regex(durationPattern).default('7d'),
  AUTH_SESSION_IDLE_TTL: z.string().regex(durationPattern).default('1d'),
  AUTH_SESSION_TOUCH_INTERVAL: z.string().regex(durationPattern).default('1m'),
  AUTH_SESSION_COOKIE_NAME: z.string().default(''),
  AUTH_SESSION_COOKIE_SECURE: z.stringbool().default(true),
  AUTH_SESSION_COOKIE_SAME_SITE: z
    .enum(['lax', 'strict', 'none'])
    .default('lax'),
  AUTH_EMAIL_VERIFICATION_PATH: z.string().default('/verify-email'),
  AUTH_PASSWORD_RESET_PATH: z.string().default('/reset-password'),
  AUTH_PASSWORD_LOG_N: z.coerce.number().int().min(10).max(22).default(17),
  AUTH_ALLOW_IN_MEMORY_STORAGE: z.stringbool().default(false),

  ...passwordPolicyEnvSchema,
  ...loginAttemptsEnvSchema,

  TOTP_ENCRYPTION_KEYS: z.string().default(''),
  AUTH_MFA_ISSUER: z.string().default('nestjs-boilerplate'),
  AUTH_MFA_WINDOW: z.coerce.number().int().min(0).max(10).default(1),
  AUTH_MFA_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
  AUTH_MFA_LOCKOUT_WINDOW: z.string().regex(durationPattern).default('15m'),
  AUTH_MFA_RECOVERY_CODES: z.coerce.number().int().min(1).default(10),
  AUTH_MFA_PENDING_TTL: z.string().regex(durationPattern).default('10m'),

  AUTH_MAGIC_LINK_PATH: z.string().default('/magic-link'),
  AUTH_MAGIC_LINK_TTL: z.string().regex(durationPattern).default('15m'),
  AUTH_MAGIC_LINK_BIND_TO_BROWSER: z.stringbool().default(true),
  AUTH_MAGIC_LINK_CODE_ENABLED: z.stringbool().default(true),
  AUTH_MAGIC_LINK_CODE_LENGTH: z.coerce
    .number()
    .int()
    .min(6)
    .max(10)
    .default(6),
  AUTH_MAGIC_LINK_CODE_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
  AUTH_MAGIC_LINK_CODE_MAX_PER_EMAIL: z.coerce.number().int().min(1).default(3),
  AUTH_MAGIC_LINK_CODE_TTL: z.string().regex(durationPattern).default('15m'),

  AUTH_HANDOFF_ALLOWED_REDIRECT_URIS: z.string().default(''),
  AUTH_HANDOFF_TTL: z.string().regex(durationPattern).default('2m'),
  AUTH_HANDOFF_MAX_PENDING_PER_USER: z.coerce.number().int().min(1).default(5),

  GOOGLE_CLIENT_ID: z.string().default(''),
  GOOGLE_CLIENT_SECRET: z.string().default(''),

  AUTH_PASSKEY_RP_ID: z.string().default(''),
  AUTH_PASSKEY_RP_NAME: z.string().default(''),
  AUTH_PASSKEY_ORIGINS: z.string().default(''),

  STORAGE_DRIVER: z.enum(['local', 's3']).default('local'),
  STORAGE_ROOT: z.string().default('storage'),
  STORAGE_SIGNING_KEY: z.string().default(''),
  S3_ENDPOINT: z.string().default(''),
  S3_REGION: z.string().default('us-east-1'),
  S3_PUBLIC_BUCKET: z.string().default(''),
  S3_PRIVATE_BUCKET: z.string().default(''),
  S3_PUBLIC_URL: z.string().default(''),
  S3_FORCE_PATH_STYLE: z.stringbool().default(false),

  OBSERVE_APP_KEY: z.string().default(''),
  OBSERVE_APP_SECRET: z.string().default(''),
  OBSERVE_SERVICE_ID: z.string().default('nestjs-boilerplate'),
});
