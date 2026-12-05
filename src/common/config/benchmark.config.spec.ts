/**
 * @file Tests for benchmark config (P10-03b).
 */

import { describe, expect, it } from 'vitest';
import {
  benchmarkConfig,
  benchmarkConfigSchema,
  validateBenchmarkConfig,
} from './benchmark.config.js';

describe('benchmarkConfig', () => {
  it('defines informational (non-blocking) defaults', () => {
    expect(benchmarkConfig.blocking).toBe(false);
    expect(benchmarkConfig.durationSeconds).toBeGreaterThan(0);
    expect(benchmarkConfig.connections).toBeGreaterThan(0);
  });

  it('captures the four required threshold metrics', () => {
    expect(benchmarkConfig.thresholds).toEqual(
      expect.objectContaining({
        minRequestsPerSec: expect.any(Number),
        maxP50LatencyMs: expect.any(Number),
        maxP95LatencyMs: expect.any(Number),
        maxP99LatencyMs: expect.any(Number),
        maxErrorRate: expect.any(Number),
      }),
    );
  });

  it('validates a correct config', () => {
    expect(validateBenchmarkConfig(benchmarkConfig)).toEqual(benchmarkConfig);
  });

  it('rejects blocking mode (must remain informational until tightened)', () => {
    expect(() =>
      validateBenchmarkConfig({
        ...benchmarkConfig,
        blocking: true,
      }),
    ).toThrow(/Invalid benchmark config/);
  });

  it('rejects invalid threshold values', () => {
    const { error } = benchmarkConfigSchema.validate({
      ...benchmarkConfig,
      thresholds: { ...benchmarkConfig.thresholds, maxErrorRate: 2 },
    });
    expect(error).toBeTruthy();
  });
});
