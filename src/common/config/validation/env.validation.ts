/**
 * @file Joi environment schema, typed Env and validateEnv helper.
 */

import Joi from 'joi';

/**
 * String schema that is required in production and optional elsewhere.
 *
 * Uses `not` + `otherwise` instead of `is` + `then`: Joi's `then` branch key
 * otherwise trips `unicorn/no-thenable`, which flags any `then` property as a
 * thenable even though this is only a Joi schema option.
 *
 * @returns The conditional Joi string schema.
 */
const productionRequiredString = (): Joi.StringSchema =>
  Joi.string()
    .empty('')
    .when('NODE_ENV', { not: 'production', otherwise: Joi.required() });

/** Joi schema validating the process environment. */
export const envSchema = Joi.object({
  PORT: Joi.number().integer().min(1).max(65535).default(3000),
  NODE_ENV: Joi.string().valid('development', 'test', 'production').required(),

  MAIL_HOST: Joi.string().allow('').optional(),
  MAIL_FROM: Joi.string().email().allow('').optional(),
  MAIL_SMTP_URL: Joi.string().uri().allow('').optional(),
  MAIL_SMTP_HOST: Joi.string().allow('').optional(),
  MAIL_SMTP_PORT: Joi.number().integer().min(1).max(65535).optional(),
  MAIL_DEFAULT_LOCALE: Joi.string().allow('').optional(),
  REDIS_URL: Joi.string().allow('').optional(),
  JWT_PRIVATE_KEY_PATH: productionRequiredString(),
  JWT_PUBLIC_KEY_PATH: productionRequiredString(),
  JWT_KID: Joi.string().allow('').optional(),
  JWT_ISSUER: Joi.string().allow('').optional(),
  JWT_AUDIENCE: Joi.string().allow('').optional(),
  JWT_ACCESS_TTL: Joi.string().allow('').optional(),
  JWT_REFRESH_TTL: Joi.string().allow('').optional(),
  SECRET_ROTATION_GRACE_MS: Joi.number().integer().min(0).optional(),
  ENCRYPTION_ACTIVE_KID: Joi.string().allow('').optional(),
  ENCRYPTION_KEYS: Joi.string().allow('').optional(),
  ENCRYPTION_BLIND_INDEX_KEY: Joi.string().allow('').optional(),

  GOOGLE_CLIENT_ID: productionRequiredString(),
  GOOGLE_CLIENT_SECRET: productionRequiredString(),
  GOOGLE_CALLBACK_URL: Joi.string().allow('').optional(),
  MICROSOFT_CLIENT_ID: productionRequiredString(),
  MICROSOFT_CLIENT_SECRET: productionRequiredString(),
  MICROSOFT_CALLBACK_URL: Joi.string().allow('').optional(),
  MICROSOFT_TENANT: Joi.string().allow('').optional(),
  GITHUB_CLIENT_ID: productionRequiredString(),
  GITHUB_CLIENT_SECRET: productionRequiredString(),
  GITHUB_CALLBACK_URL: Joi.string().allow('').optional(),
  APPLE_CLIENT_ID: productionRequiredString(),
  APPLE_CLIENT_SECRET: productionRequiredString(),
  APPLE_CALLBACK_URL: Joi.string().allow('').optional(),
  APPLE_TEAM_ID: Joi.string().allow('').optional(),
  APPLE_KEY_ID: Joi.string().allow('').optional(),
  APPLE_PRIVATE_KEY_PATH: Joi.string().allow('').optional(),
  X_CLIENT_ID: productionRequiredString(),
  X_CLIENT_SECRET: productionRequiredString(),
  X_CALLBACK_URL: Joi.string().allow('').optional(),
  X_USE_PKCE: Joi.string().valid('true', 'false').allow('').optional(),

  QUEUE_REDIS_URL: Joi.string().uri().allow('').optional(),
  QUEUE_PREFIX: Joi.string().allow('').optional(),
  QUEUE_DEFAULT_ATTEMPTS: Joi.number().integer().min(1).optional(),

  DATABASE_URL: Joi.string().uri().required(),
  DATABASE_SSL: Joi.string().allow('').optional(),
  DATABASE_POOL_SIZE: Joi.number().integer().min(1).optional(),

  CACHE_REDIS_URL: Joi.string().uri().allow('').optional(),
  CACHE_TTL_SECONDS: Joi.number().integer().min(1).optional(),

  HTTP_TIMEOUT_MS: Joi.number().integer().min(1).optional(),
  HTTP_MAX_REDIRECTS: Joi.number().integer().min(0).optional(),
  HTTP_RETRY_ATTEMPTS: Joi.number().integer().min(0).optional(),

  THROTTLE_TTL_MS: Joi.number().integer().min(1).optional(),
  THROTTLE_LIMIT: Joi.number().integer().min(1).optional(),

  IDEMPOTENCY_TTL_SECONDS: Joi.number().integer().min(1).optional(),

  BREAKER_FAILURE_THRESHOLD: Joi.number().integer().min(1).optional(),
  BREAKER_RESET_TIMEOUT_MS: Joi.number().integer().min(1).optional(),
  BREAKER_HALF_OPEN_MAX_CALLS: Joi.number().integer().min(1).optional(),
  RESILIENCE_ENABLED: Joi.string()
    .valid('true', 'false', '1', '0')
    .allow('')
    .optional(),

  SECURITY_DUMMY_HASH: Joi.string().allow('').optional(),
  SECURITY_TIMING_TOLERANCE_MS: Joi.number().integer().min(1).optional(),
  SECURITY_TIMING_SAMPLES: Joi.number().integer().min(1).optional(),

  BREACH_API_BASE_URL: Joi.string().uri().allow('').optional(),
  BREACH_API_TOKEN: Joi.string().allow('').optional(),

  LOCKOUT_MAX_FAILED_ATTEMPTS: Joi.number().integer().min(1).optional(),
  LOCKOUT_WINDOW_SECONDS: Joi.number().integer().min(1).optional(),
  LOCKOUT_LOCK_SECONDS: Joi.number().integer().min(1).optional(),
  LOCKOUT_TEMPORARY_LOCK_SECONDS: Joi.number().integer().min(1).optional(),
  LOCKOUT_PERMANENT_AFTER_CYCLES: Joi.number().integer().min(1).optional(),
  SECURITY_LOCKOUT_MAX_FAILED_ATTEMPTS: Joi.number()
    .integer()
    .min(1)
    .optional(),
  SECURITY_LOCKOUT_WINDOW_SECONDS: Joi.number().integer().min(1).optional(),
  SECURITY_LOCKOUT_LOCK_SECONDS: Joi.number().integer().min(1).optional(),

  DEVICE_BINDING_GRACE_MS: Joi.number().integer().min(0).optional(),

  RATE_LIMIT_ACCOUNT_WINDOW_SECONDS: Joi.number().integer().min(1).optional(),
  RATE_LIMIT_ACCOUNT_LIMIT: Joi.number().integer().min(1).optional(),
  RATE_LIMIT_SLIDING_WINDOW_MS: Joi.number().integer().min(1).optional(),
  RATE_LIMIT_SLIDING_MAX: Joi.number().integer().min(1).optional(),
  RATE_LIMIT_SLIDING_KEY_PREFIX: Joi.string().allow('').optional(),
  RATE_LIMIT_SLIDING_ENABLED: Joi.string()
    .valid('true', 'false', '1', '0')
    .allow('')
    .optional(),

  METRICS_ENABLED: Joi.string()
    .valid('true', 'false', '1', '0')
    .allow('')
    .optional(),
  METRICS_PATH: Joi.string().trim().allow('').optional(),
  METRICS_AUTH_HEADER: Joi.string().trim().allow('').optional(),
  METRICS_AUTH_TOKEN_ENV: Joi.string().trim().allow('').optional(),
  METRICS_AUTH_TOKEN: Joi.string().allow('').optional(),

  OTEL_SERVICE_NAME: Joi.string().trim().min(1).allow('').optional(),
  OTEL_ENABLED: Joi.string()
    .valid('true', 'false', '1', '0')
    .allow('')
    .optional(),
  OTEL_EXPORTER_TYPE: Joi.string().valid('otlp', 'none').allow('').optional(),
  OTEL_SAMPLE_RATE: Joi.number().min(0).max(1).optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: Joi.string().uri().allow('').optional(),

  TELEGRAM_ENABLED: Joi.string()
    .valid('true', 'false', '1', '0')
    .allow('')
    .optional(),
  TELEGRAM_BOT_TOKEN: Joi.string().allow('').optional(),
  TELEGRAM_CHAT_ID: Joi.string().allow('').optional(),
  TELEGRAM_API_BASE_URL: Joi.string().uri().allow('').optional(),
  TELEGRAM_TIMEOUT_MS: Joi.number().integer().min(1).optional(),

  SLACK_ENABLED: Joi.string()
    .valid('true', 'false', '1', '0')
    .allow('')
    .optional(),
  SLACK_WEBHOOK_URL: Joi.string().uri().allow('').optional(),
  SLACK_TIMEOUT_MS: Joi.number().integer().min(1).optional(),

  DISCORD_ENABLED: Joi.string()
    .valid('true', 'false', '1', '0')
    .allow('')
    .optional(),
  DISCORD_WEBHOOK_URL: Joi.string().uri().allow('').optional(),
  DISCORD_TIMEOUT_MS: Joi.number().integer().min(1).optional(),

  ALERTS_ENABLED: Joi.string()
    .valid('true', 'false', '1', '0')
    .allow('')
    .optional(),
  ALERTS_CHANNELS: Joi.string().allow('').optional(),
  ALERTS_DEDUPE_WINDOW_MS: Joi.number().integer().min(1).optional(),
  ALERT_EMAIL_TO: Joi.string().allow('').optional(),
});

/** Typed environment values produced by {@link validateEnv}. */
export interface Env {
  PORT: number;
  NODE_ENV: 'development' | 'test' | 'production';
  MAIL_HOST?: string;
  MAIL_FROM?: string;
  MAIL_SMTP_URL?: string;
  MAIL_SMTP_HOST?: string;
  MAIL_SMTP_PORT?: number;
  MAIL_DEFAULT_LOCALE?: string;
  REDIS_URL?: string;
  JWT_PRIVATE_KEY_PATH?: string;
  JWT_PUBLIC_KEY_PATH?: string;
  JWT_KID?: string;
  JWT_ISSUER?: string;
  JWT_AUDIENCE?: string;
  JWT_ACCESS_TTL?: string;
  JWT_REFRESH_TTL?: string;
  SECRET_ROTATION_GRACE_MS?: number;
  ENCRYPTION_ACTIVE_KID?: string;
  ENCRYPTION_KEYS?: string;
  ENCRYPTION_BLIND_INDEX_KEY?: string;

  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_CALLBACK_URL?: string;
  MICROSOFT_CLIENT_ID?: string;
  MICROSOFT_CLIENT_SECRET?: string;
  MICROSOFT_CALLBACK_URL?: string;
  MICROSOFT_TENANT?: string;
  GITHUB_CLIENT_ID?: string;
  GITHUB_CLIENT_SECRET?: string;
  GITHUB_CALLBACK_URL?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_CLIENT_SECRET?: string;
  APPLE_CALLBACK_URL?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY_PATH?: string;
  X_CLIENT_ID?: string;
  X_CLIENT_SECRET?: string;
  X_CALLBACK_URL?: string;
  X_USE_PKCE?: string;
  DATABASE_URL: string;
  DATABASE_SSL?: string;
  DATABASE_POOL_SIZE?: number;
  CACHE_REDIS_URL?: string;
  CACHE_TTL_SECONDS?: number;

  HTTP_TIMEOUT_MS?: number;
  HTTP_MAX_REDIRECTS?: number;
  HTTP_RETRY_ATTEMPTS?: number;

  THROTTLE_TTL_MS?: number;
  THROTTLE_LIMIT?: number;

  IDEMPOTENCY_TTL_SECONDS?: number;

  BREAKER_FAILURE_THRESHOLD?: number;
  BREAKER_RESET_TIMEOUT_MS?: number;
  BREAKER_HALF_OPEN_MAX_CALLS?: number;
  RESILIENCE_ENABLED?: string;

  SECURITY_DUMMY_HASH?: string;
  SECURITY_TIMING_TOLERANCE_MS?: number;
  SECURITY_TIMING_SAMPLES?: number;

  BREACH_API_BASE_URL?: string;
  BREACH_API_TOKEN?: string;

  LOCKOUT_MAX_FAILED_ATTEMPTS?: number;
  LOCKOUT_WINDOW_SECONDS?: number;
  LOCKOUT_LOCK_SECONDS?: number;
  LOCKOUT_TEMPORARY_LOCK_SECONDS?: number;
  LOCKOUT_PERMANENT_AFTER_CYCLES?: number;
  SECURITY_LOCKOUT_MAX_FAILED_ATTEMPTS?: number;
  SECURITY_LOCKOUT_WINDOW_SECONDS?: number;
  SECURITY_LOCKOUT_LOCK_SECONDS?: number;
  DEVICE_BINDING_GRACE_MS?: number;

  RATE_LIMIT_ACCOUNT_WINDOW_SECONDS?: number;
  RATE_LIMIT_ACCOUNT_LIMIT?: number;
  RATE_LIMIT_SLIDING_WINDOW_MS?: number;
  RATE_LIMIT_SLIDING_MAX?: number;
  RATE_LIMIT_SLIDING_KEY_PREFIX?: string;
  RATE_LIMIT_SLIDING_ENABLED?: string;

  METRICS_ENABLED?: string;
  METRICS_PATH?: string;
  METRICS_AUTH_HEADER?: string;
  METRICS_AUTH_TOKEN_ENV?: string;
  METRICS_AUTH_TOKEN?: string;

  OTEL_SERVICE_NAME?: string;
  OTEL_ENABLED?: string;
  OTEL_EXPORTER_TYPE?: 'otlp' | 'none' | '';
  OTEL_SAMPLE_RATE?: number;
  OTEL_EXPORTER_OTLP_ENDPOINT?: string;

  TELEGRAM_ENABLED?: string;
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_CHAT_ID?: string;
  TELEGRAM_API_BASE_URL?: string;
  TELEGRAM_TIMEOUT_MS?: number;

  SLACK_ENABLED?: string;
  SLACK_WEBHOOK_URL?: string;
  SLACK_TIMEOUT_MS?: number;

  DISCORD_ENABLED?: string;
  DISCORD_WEBHOOK_URL?: string;
  DISCORD_TIMEOUT_MS?: number;

  QUEUE_REDIS_URL?: string;
  QUEUE_PREFIX?: string;
  QUEUE_DEFAULT_ATTEMPTS?: number;
}

/**
 * Validates a raw environment object against {@link envSchema}.
 *
 * @param config - Raw environment values.
 * @returns The validated and typed environment.
 * @throws {Error} When validation fails.
 */
export function validateEnv(config: Record<string, unknown>): Env {
  const { error, value } = envSchema.validate(config, {
    abortEarly: false,
    allowUnknown: true,
  });
  if (error) {
    throw new Error(`Environment validation error: ${error.message}`);
  }
  return value as Env;
}
