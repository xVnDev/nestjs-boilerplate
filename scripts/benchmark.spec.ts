/**
 * @file Tests for benchmark scenarios and runner (P10-03a/d).
 */

import { describe, expect, it, vi } from 'vitest';
import {
  buildBenchmarkScenarios,
  DEFAULT_BENCHMARK_SEED,
  isMainModule,
  parseArgs,
  runBenchmark,
  summarizeResult,
} from './benchmark.mjs';

describe('benchmark scenarios', () => {
  it('builds deterministic scenarios from the same seed', () => {
    const a = buildBenchmarkScenarios(DEFAULT_BENCHMARK_SEED);
    const b = buildBenchmarkScenarios(DEFAULT_BENCHMARK_SEED);
    expect(a).toEqual(b);
    expect(a.map((s) => s.name)).toEqual(['health', 'login', 'users-read']);
  });

  it('uses placeholder non-PII fixtures', () => {
    const scenarios = buildBenchmarkScenarios(DEFAULT_BENCHMARK_SEED);
    const login = scenarios.find((s) => s.name === 'login');
    expect(login?.body).toContain('@example.invalid');
    expect(login?.body).not.toMatch(/@gmail\.com|@yahoo\.com/);
    expect(login?.body).toContain('Bench-');
  });

  it('parseArgs supports duration/json/seed flags', () => {
    expect(
      parseArgs(['--duration', '5', '--json', '--seed', '42', '--url', 'http://x']),
    ).toMatchObject({ duration: 5, json: true, seed: 42, url: 'http://x' });
  });

  it('summarizeResult maps autocannon fields', () => {
    expect(
      summarizeResult('health', {
        requests: { average: 123.4 },
        latency: { p50: 1, p97_5: 2, p99: 3 },
        errors: 1,
        timeouts: 2,
        non2xx: 4,
      }),
    ).toEqual({
      name: 'health',
      requestsPerSec: 123.4,
      latencyP50Ms: 1,
      latencyP95Ms: 2,
      latencyP99Ms: 3,
      errors: 3,
      non2xx: 4,
    });
  });

  it('runBenchmark invokes runner per scenario and returns a report', async () => {
    const run = vi.fn(async () => ({
      requests: { average: 10 },
      latency: { p50: 1, p97_5: 2, p99: 3 },
      errors: 0,
      timeouts: 0,
      non2xx: 0,
    }));

    const report = await runBenchmark(
      {
        url: 'http://127.0.0.1:3000',
        duration: 1,
        connections: 1,
        seed: DEFAULT_BENCHMARK_SEED,
        json: true,
        out: '',
        dryRun: false,
      },
      { run },
    );

    expect(run).toHaveBeenCalledTimes(3);
    expect(report.seed).toBe(DEFAULT_BENCHMARK_SEED);
    expect(report.scenarios).toHaveLength(3);
    expect(report.scenarios[0]).toMatchObject({ name: 'health', requestsPerSec: 10 });
  });

  it('runBenchmark dry-run skips runner and returns finite schema', async () => {
    const run = vi.fn();
    const report = await runBenchmark(
      {
        url: 'http://127.0.0.1:3000',
        duration: 1,
        connections: 1,
        seed: DEFAULT_BENCHMARK_SEED,
        json: true,
        out: '',
        dryRun: true,
      },
      { run },
    );

    expect(run).not.toHaveBeenCalled();
    expect(report.scenarios).toHaveLength(3);
    for (const scenario of report.scenarios) {
      expect(Number.isFinite(scenario.requestsPerSec)).toBe(true);
      expect(Number.isFinite(scenario.latencyP50Ms)).toBe(true);
      expect(Number.isFinite(scenario.latencyP95Ms)).toBe(true);
      expect(Number.isFinite(scenario.latencyP99Ms)).toBe(true);
      expect(Number.isFinite(scenario.errors)).toBe(true);
    }
  });

  it('detects main module path', () => {
    expect(isMainModule('/tmp/scripts/benchmark.mjs')).toBe(true);
    expect(isMainModule('/tmp/scripts/other.mjs')).toBe(false);
  });
});