/**
 * @file Tests for benchmark baseline doc (P10-03c).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const baselineDoc = readFileSync(resolve(ROOT, 'docs/perf/baseline.md'), 'utf8');
const baselineJson = JSON.parse(
  readFileSync(resolve(ROOT, 'benchmark-results.json'), 'utf8'),
) as {
  url: string;
  scenarios: Array<{
    name: string;
    requestsPerSec: number;
    latencyP50Ms: number;
    latencyP95Ms: number;
    latencyP99Ms: number;
    errors: number;
  }>;
};

describe('benchmark baseline (P10-03c)', () => {
  it('documents all four required metrics', () => {
    expect(baselineDoc).toContain('Requests/sec');
    expect(baselineDoc).toContain('p50 latency');
    expect(baselineDoc).toContain('p95 latency');
    expect(baselineDoc).toContain('p99 latency');
    expect(baselineDoc).toMatch(/Errors/);
  });

  it('records reproduction commands that match package scripts', () => {
    const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as {
      scripts: Record<string, string>;
    };
    expect(baselineDoc).toContain('npm run benchmark --');
    expect(baselineDoc).toContain('npm run start:prod');
    expect(pkg.scripts.benchmark).toBe('node scripts/benchmark.mjs');
    expect(pkg.scripts['start:prod']).toBeTruthy();
  });

  it('states values are baseline-only and not enforced SLOs', () => {
    expect(baselineDoc).toMatch(/baseline values only/i);
    expect(baselineDoc).toMatch(/not enforced SLOs/i);
    expect(baselineDoc).toMatch(/non-blocking/i);
  });

  it('has finite numeric baseline metrics for each scenario', () => {
    expect(baselineJson.scenarios.length).toBeGreaterThanOrEqual(3);
    for (const scenario of baselineJson.scenarios) {
      expect(Number.isFinite(scenario.requestsPerSec)).toBe(true);
      expect(Number.isFinite(scenario.latencyP50Ms)).toBe(true);
      expect(Number.isFinite(scenario.latencyP95Ms)).toBe(true);
      expect(Number.isFinite(scenario.latencyP99Ms)).toBe(true);
      expect(Number.isFinite(scenario.errors)).toBe(true);
    }
  });

  it('contains no real credentials or PII markers', () => {
    expect(baselineDoc).not.toMatch(/@gmail\.com|@yahoo\.com|@hotmail\.com/);
    expect(baselineDoc).not.toMatch(/password\s*[:=]\s*["']?(?!Bench-)[^\s"']{8,}/i);
    expect(baselineJson.url).not.toMatch(/token=|password=/i);
  });
});