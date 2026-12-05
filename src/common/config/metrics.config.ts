/**
 * @file Typed metrics configuration slice registered via registerAs.
 */

import { registerAs } from '@nestjs/config';
import * as Joi from 'joi';

/** Typed shape of the metrics configuration slice. */
export interface MetricsConfig {
  /** Whether the Prometheus endpoint is exposed. */
  enabled: boolean;
  /** HTTP path where metrics are served. */
  path: string;
  /** Header name carrying the scrape auth token. */
  authHeader: string;
  /** Environment variable name holding the scrape auth token. */
  authTokenEnvName: string;
  /** Optional scrape auth token value read from env. */
  authToken?: string;
}

export const metricsConfigSchema = Joi.object<MetricsConfig>({
  enabled: Joi.boolean().required(),
  path: Joi.string().pattern(/^\//).min(2).required(),
  authHeader: Joi.string().trim().min(1).required(),
  authTokenEnvName: Joi.string().trim().min(1).required(),
  authToken: Joi.string().optional(),
});

function readBoolean(envValue: unknown, fallback: boolean): boolean {
  if (typeof envValue !== 'string') return fallback;
  const normalized = envValue.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') return true;
  if (normalized === 'false' || normalized === '0') return false;
  return fallback;
}

function readPath(envValue: unknown): string {
  if (typeof envValue !== 'string') return '/metrics';
  const trimmed = envValue.trim();
  if (trimmed.length === 0) return '/metrics';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

/**
 * Typed metrics configuration slice.
 *
 * @returns Metrics config derived from environment.
 */
export const metricsConfig = registerAs<MetricsConfig>('metrics', () => {
  const env = process.env as Record<string, string | undefined>;
  const authTokenEnvName =
    env.METRICS_AUTH_TOKEN_ENV?.trim() || 'METRICS_AUTH_TOKEN';
  const config: MetricsConfig = {
    enabled: readBoolean(env.METRICS_ENABLED, true),
    path: readPath(env.METRICS_PATH),
    authHeader: env.METRICS_AUTH_HEADER?.trim() || 'x-metrics-token',
    authTokenEnvName,
    authToken: env[authTokenEnvName]?.trim() || undefined,
  };

  const { error, value } = metricsConfigSchema.validate(config, {
    abortEarly: false,
    allowUnknown: false,
  });
  if (error) {
    throw new Error(`Metrics config validation error: ${error.message}`);
  }
  return value as MetricsConfig;
});

/** DI token for the metrics config slice. */
export const METRICS_CONFIG = metricsConfig.KEY;

/** Loads metrics config without Nest container (bootstrap/tests). */
export function loadMetricsConfigFromEnv(): MetricsConfig {
  return metricsConfig() as MetricsConfig;
}
