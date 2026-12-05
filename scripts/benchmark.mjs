#!/usr/bin/env node
/**
 * @file Repeatable benchmark runner (P10-03a).
 * Runs deterministic scenarios against a target base URL.
 */

import autocannon from 'autocannon';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildBenchmarkScenarios, DEFAULT_BENCHMARK_SEED } from './benchmark-scenarios.ts';

export { buildBenchmarkScenarios, DEFAULT_BENCHMARK_SEED };

export function parseArgs(argv) {
  const out = {
    url: 'http://127.0.0.1:3000',
    duration: 10,
    connections: 10,
    seed: DEFAULT_BENCHMARK_SEED,
    json: false,
    out: 'benchmark-results.json',
    dryRun: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--url') out.url = argv[++i];
    else if (arg === '--duration') out.duration = Number(argv[++i]);
    else if (arg === '--connections') out.connections = Number(argv[++i]);
    else if (arg === '--seed') out.seed = Number(argv[++i]);
    else if (arg === '--json') out.json = true;
    else if (arg === '--out') out.out = argv[++i];
    else if (arg === '--dry-run') out.dryRun = true;
  }
  return out;
}

export function summarizeResult(name, result) {
  return {
    name,
    requestsPerSec: result.requests?.average ?? 0,
    latencyP50Ms: result.latency?.p50 ?? 0,
    latencyP95Ms: result.latency?.p97_5 ?? result.latency?.p99 ?? 0,
    latencyP99Ms: result.latency?.p99 ?? 0,
    errors: (result.errors ?? 0) + (result.timeouts ?? 0),
    non2xx: result.non2xx ?? 0,
  };
}

export async function runBenchmark(options, deps = {}) {
  const run = deps.run ?? autocannon;
  const scenarios = buildBenchmarkScenarios(options.seed);
  const results = [];

  for (const scenario of scenarios) {
    if (options.dryRun) {
      results.push({
        name: scenario.name,
        requestsPerSec: 0,
        latencyP50Ms: 0,
        latencyP95Ms: 0,
        latencyP99Ms: 0,
        errors: 0,
        non2xx: 0,
      });
      continue;
    }
    const result = await run({
      url: `${options.url}${scenario.path}`,
      method: scenario.method,
      connections: options.connections,
      duration: options.duration,
      headers: scenario.headers,
      body: scenario.body,
    });
    results.push(summarizeResult(scenario.name, result));
  }

  const report = {
    seed: options.seed,
    url: options.url,
    durationSeconds: options.duration,
    connections: options.connections,
    scenarios: results,
  };

  if (options.out) {
    const outPath = resolve(options.out);
    mkdirSync(resolve(outPath, '..'), { recursive: true });
    writeFileSync(outPath, JSON.stringify(report, null, 2));
  }

  return report;
}

export function isMainModule(argv1) {
  return argv1?.endsWith('benchmark.mjs') ?? false;
}

if (isMainModule(process.argv[1])) {
  const options = parseArgs(process.argv.slice(2));
  const report = await runBenchmark(options);
  const output = JSON.stringify(report, null, 2);
  if (options.json) {
    console.log(output);
  } else {
    console.log(`Benchmark complete (seed=${report.seed})`);
    for (const s of report.scenarios) {
      console.log(
        `- ${s.name}: ${s.requestsPerSec} req/s, p99=${s.latencyP99Ms}ms, errors=${s.errors}`,
      );
    }
  }
}
