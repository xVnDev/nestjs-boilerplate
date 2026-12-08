import { z } from 'zod';
import { nodeEnvs } from './app.config.js';
import { logLevels } from './logging.config.js';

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
  SHUTDOWN_HOOKS: z.stringbool().default(true),

  LOG_LEVEL: z.enum(logLevels).default('info'),
  LOG_SINKS: z.string().default('stdout'),
  LOG_FILE_PATH: z.string().default('logs/app.log'),
  LOG_SEARCH_NODE: z.string().url().default('http://localhost:9200'),
  LOG_SEARCH_INDEX: z.string().min(1).default('app-logs'),
  LOG_SEARCH_USERNAME: z.string().default(''),
  LOG_SEARCH_PASSWORD: z.string().default(''),
  LOG_SEARCH_API_KEY: z.string().default(''),
  LOG_SEARCH_FLUSH_BYTES: z.coerce.number().int().positive().default(1000),
  LOG_SEARCH_FLUSH_INTERVAL_MS: z.coerce
    .number()
    .int()
    .positive()
    .default(5000),
  LOG_SEARCH_MAX_BUFFER_BYTES: z.coerce
    .number()
    .int()
    .positive()
    .default(5_000_000),

  OBSERVE_APP_KEY: z.string().default(''),
  OBSERVE_APP_SECRET: z.string().default(''),
  OBSERVE_SERVICE_ID: z.string().default('nestjs-boilerplate'),
});
