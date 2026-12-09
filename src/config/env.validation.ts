import { z } from 'zod';
import { nodeEnvs } from './app.config.js';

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

  EVENT_EMITTER_WILDCARD: z.stringbool().default(true),
  EVENT_EMITTER_DELIMITER: z.string().min(1).default('.'),
  EVENT_EMITTER_MAX_LISTENERS: z.coerce.number().int().positive().default(20),
  EVENT_EMITTER_VERBOSE_MEMORY_LEAK: z.stringbool().default(true),

  OBSERVE_APP_KEY: z.string().default(''),
  OBSERVE_APP_SECRET: z.string().default(''),
  OBSERVE_SERVICE_ID: z.string().default('nestjs-boilerplate'),
});
