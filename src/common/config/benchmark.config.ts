/**
 * @file Typed benchmark configuration (P10-03b).
 * Thresholds are informational (non-blocking) and can be tightened later.
 */

import * as Joi from 'joi';

export interface BenchmarkThresholds {
  /** Minimum acceptable requests/sec (informational). */
  minRequestsPerSec: number;
  /** Maximum acceptable p50 latency in ms (informational). */
  maxP50LatencyMs: number;
  /** Maximum acceptable p95 latency in ms (informational). */
  maxP95LatencyMs: number;
  /** Maximum acceptable p99 latency in ms (informational). */
  maxP99LatencyMs: number;
  /** Maximum acceptable error rate (0..1, informational). */
  maxErrorRate: number;
}

export interface BenchmarkConfig {
  /** Duration in seconds for CI benchmark runs. */
  durationSeconds: number;
  /** Concurrent connections for CI benchmark runs. */
  connections: number;
  /** Whether benchmark gate is blocking (should remain false until baseline is trusted). */
  blocking: boolean;
  /** Informational thresholds. */
  thresholds: BenchmarkThresholds;
}

export const benchmarkConfigSchema = Joi.object<BenchmarkConfig>({
  durationSeconds: Joi.number().integer().min(1).required(),
  connections: Joi.number().integer().min(1).required(),
  blocking: Joi.boolean().valid(false).required(),
  thresholds: Joi.object<BenchmarkThresholds>({
    minRequestsPerSec: Joi.number().min(0).required(),
    maxP50LatencyMs: Joi.number().min(0).required(),
    maxP95LatencyMs: Joi.number().min(0).required(),
    maxP99LatencyMs: Joi.number().min(0).required(),
    maxErrorRate: Joi.number().min(0).max(1).required(),
  }).required(),
});

export const benchmarkConfig: BenchmarkConfig = {
  durationSeconds: 10,
  connections: 10,
  blocking: false,
  thresholds: {
    minRequestsPerSec: 0,
    maxP50LatencyMs: 1000,
    maxP95LatencyMs: 2000,
    maxP99LatencyMs: 5000,
    maxErrorRate: 1,
  },
};

export function validateBenchmarkConfig(
  config: unknown = benchmarkConfig,
): BenchmarkConfig {
  const { error, value } = benchmarkConfigSchema.validate(config, {
    abortEarly: false,
    convert: false,
  });
  if (error) {
    throw new Error(`Invalid benchmark config: ${error.message}`);
  }
  return value as BenchmarkConfig;
}
