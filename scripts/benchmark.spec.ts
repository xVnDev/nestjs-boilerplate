/**
 * @file Tests for benchmark scenarios and runner (P10-03a/d).
 */

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  buildBenchmarkScenarios,
  DEFAULT_BENCHMARK_SEED,
  isMainModule,
  parseArgs,
  runBenchmark,
  summarizeResult,
} from './benchmark.mjs';

const SCRIPT_URL = new URL('./benchmark.mjs', import.meta.url).href;

function tempOut() {
  const dir = mkdtempSync(join(tmpdir(), 'nestjs-ddd-bench-unit-'));
  return { dir, out: join(dir, 'benchmark-results.json') };
}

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

  it('parseArgs supports every remaining flag and ignores unknown args', () => {
    expect(
      parseArgs([
        '--connections',
        '7',
        '--out',
        'custom.json',
        '--dry-run',
        '--unknown',
      ]),
    ).toMatchObject({
      connections: 7,
      out: 'custom.json',
      dryRun: true,
    });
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

  it('summarizeResult falls back to p99 when p97_5 is missing', () => {
    expect(
      summarizeResult('health', {
        latency: { p50: 1, p99: 9 },
        errors: 1,
      }),
    ).toMatchObject({ latencyP95Ms: 9, latencyP99Ms: 9 });
  });

  it('summarizeResult defaults missing metrics to zero', () => {
    expect(summarizeResult('health', {})).toEqual({
      name: 'health',
      requestsPerSec: 0,
      latencyP50Ms: 0,
      latencyP95Ms: 0,
      latencyP99Ms: 0,
      errors: 0,
      non2xx: 0,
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

  it('runBenchmark defaults dependencies and skips writing when out is empty', async () => {
    const report = await runBenchmark({
      url: 'http://127.0.0.1:3000',
      duration: 1,
      connections: 1,
      seed: DEFAULT_BENCHMARK_SEED,
      json: false,
      out: '',
      dryRun: true,
    });

    expect(report.scenarios).toHaveLength(3);
  });

  it('runBenchmark writes the report to disk when out is set', async () => {
    const { dir, out } = tempOut();
    try {
      const run = vi.fn(async () => ({
        requests: { average: 5 },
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
          out,
          dryRun: false,
        },
        { run },
      );

      expect(JSON.parse(readFileSync(out, 'utf8'))).toEqual(report);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('detects main module path', () => {
    expect(isMainModule('/tmp/scripts/benchmark.mjs')).toBe(true);
    expect(isMainModule('/tmp/scripts/other.mjs')).toBe(false);
    expect(isMainModule(undefined)).toBe(false);
  });
});

describe('benchmark CLI entry point', () => {
  it('runs with --json, writes the report and prints JSON', async () => {
    const { dir, out } = tempOut();
    const originalArgv = process.argv;
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      vi.resetModules();
      process.argv = [
        process.execPath,
        fileURLToPath(SCRIPT_URL),
        '--dry-run',
        '--json',
        '--out',
        out,
      ];
      await import(SCRIPT_URL);

      expect(log).toHaveBeenCalledWith(expect.stringContaining('"scenarios"'));
      const written = JSON.parse(readFileSync(out, 'utf8')) as {
        scenarios: unknown[];
      };
      expect(written.scenarios).toHaveLength(3);
    } finally {
      process.argv = originalArgv;
      log.mockRestore();
      rmSync(dir, { recursive: true, force: true });
      vi.resetModules();
    }
  });

  it('runs in human-readable mode with a summary per scenario', async () => {
    const { dir, out } = tempOut();
    const originalArgv = process.argv;
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});

    try {
      vi.resetModules();
      process.argv = [
        process.execPath,
        fileURLToPath(SCRIPT_URL),
        '--dry-run',
        '--out',
        out,
      ];
      await import(SCRIPT_URL);

      expect(log).toHaveBeenCalledWith(
        expect.stringContaining('Benchmark complete'),
      );
      expect(log).toHaveBeenCalledWith(
        expect.stringMatching(/health: 0 req\/s, p99=0ms, errors=0/),
      );
    } finally {
      process.argv = originalArgv;
      log.mockRestore();
      rmSync(dir, { recursive: true, force: true });
      vi.resetModules();
    }
  });
});
