/**
 * @file Type declarations for the benchmark runner (P10-03a/d).
 * Keeps the `.mjs` script importable from typed specs without enabling
 * `allowJs` across the whole repository.
 */

import type { BenchmarkScenario } from './benchmark-scenarios.js';

export {
  buildBenchmarkScenarios,
  DEFAULT_BENCHMARK_SEED,
  type BenchmarkScenario,
} from './benchmark-scenarios.js';

export interface BenchmarkOptions {
  url: string;
  duration: number;
  connections: number;
  seed: number;
  json: boolean;
  out: string;
  dryRun: boolean;
}

export interface BenchmarkScenarioResult {
  name: string;
  requestsPerSec: number;
  latencyP50Ms: number;
  latencyP95Ms: number;
  latencyP99Ms: number;
  errors: number;
  non2xx: number;
}

export interface BenchmarkReport {
  seed: number;
  url: string;
  durationSeconds: number;
  connections: number;
  scenarios: BenchmarkScenarioResult[];
}

export interface AutocannonResultLike {
  requests?: { average?: number };
  latency?: { p50?: number; p97_5?: number; p99?: number };
  errors?: number;
  timeouts?: number;
  non2xx?: number;
}

export interface BenchmarkRunInput {
  url: string;
  method: BenchmarkScenario['method'];
  connections: number;
  duration: number;
  headers?: Record<string, string>;
  body?: string;
}

export type BenchmarkRunner = (
  input: BenchmarkRunInput,
) => Promise<AutocannonResultLike>;

export function parseArgs(argv: string[]): BenchmarkOptions;

export function summarizeResult(
  name: string,
  result: AutocannonResultLike,
): BenchmarkScenarioResult;

export function runBenchmark(
  options: BenchmarkOptions,
  deps?: { run?: BenchmarkRunner },
): Promise<BenchmarkReport>;

export function isMainModule(argv1?: string): boolean;
