/**
 * @file Unit tests for the metrics config slice.
 */

import { describe, expect, it } from 'vitest';
import {
  metricsConfig,
  loadMetricsConfigFromEnv,
  metricsConfigSchema,
  type MetricsConfig,
} from './metrics.config.js';

describe('metricsConfig', () => {
  it('returns typed defaults', () => {
    delete process.env.METRICS_ENABLED;
    delete process.env.METRICS_PATH;
    delete process.env.METRICS_AUTH_HEADER;
    delete process.env.METRICS_AUTH_TOKEN_ENV;
    delete process.env.METRICS_AUTH_TOKEN;

    const cfg = metricsConfig() as MetricsConfig;
    expect(cfg.enabled).toBe(true);
    expect(cfg.path).toBe('/metrics');
    expect(cfg.authHeader).toBe('x-metrics-token');
    expect(cfg.authTokenEnvName).toBe('METRICS_AUTH_TOKEN');
    expect(cfg.authToken).toBeUndefined();
  });

  it('reads configured values and token env indirection', () => {
    process.env.METRICS_ENABLED = 'false';
    process.env.METRICS_PATH = 'internal/metrics';
    process.env.METRICS_AUTH_HEADER = 'x-scrape-token';
    process.env.METRICS_AUTH_TOKEN_ENV = 'CUSTOM_METRICS_TOKEN';
    process.env.CUSTOM_METRICS_TOKEN = 'secret-token';

    const cfg = loadMetricsConfigFromEnv();
    expect(cfg.enabled).toBe(false);
    expect(cfg.path).toBe('/internal/metrics');
    expect(cfg.authHeader).toBe('x-scrape-token');
    expect(cfg.authTokenEnvName).toBe('CUSTOM_METRICS_TOKEN');
    expect(cfg.authToken).toBe('secret-token');
  });

  it('normalizes boolean/path edge cases', () => {
    process.env.METRICS_ENABLED = '0';
    process.env.METRICS_PATH = '   ';

    const cfg = metricsConfig() as MetricsConfig;
    expect(cfg.enabled).toBe(false);
    expect(cfg.path).toBe('/metrics');
  });

  it('accepts true boolean values', () => {
    process.env.METRICS_ENABLED = '1';

    const cfg = metricsConfig() as MetricsConfig;
    expect(cfg.enabled).toBe(true);
  });

  it('falls back when METRICS_ENABLED is not recognized', () => {
    process.env.METRICS_ENABLED = 'yes';

    const cfg = metricsConfig() as MetricsConfig;
    expect(cfg.enabled).toBe(true);
  });

  it('rejects invalid config via Joi schema', () => {
    const { error } = metricsConfigSchema.validate({
      enabled: true,
      path: 'metrics',
      authHeader: 'x-metrics-token',
      authTokenEnvName: 'METRICS_AUTH_TOKEN',
    });
    expect(error).toBeTruthy();
  });

  it('throws when metrics config is invalid', () => {
    process.env.METRICS_PATH = '/';

    expect(() => metricsConfig()).toThrow(/Metrics config validation error/);
  });
});

