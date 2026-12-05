/**
 * @file Benchmark smoke e2e verification (P10-03d).
 * Runs a short benchmark against a local stub app and validates schema/baseline.
 */

import { createServer, type Server } from 'node:http';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { runBenchmark } from '../scripts/benchmark.mjs';

const ROOT = resolve(import.meta.dirname, '..');

describe('Benchmark smoke (e2e)', () => {
  let server: Server;
  let baseUrl: string;

  beforeAll(async () => {
    server = createServer((req, res) => {
      if (req.method === 'POST') {
        let body = '';
        req.on('data', (chunk) => {
          body += chunk;
        });
        req.on('end', () => {
          void body;
          res.writeHead(401, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ statusCode: 401, message: 'Unauthorized' }));
        });
        return;
      }

      if (req.url?.startsWith('/health')) {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ status: 'ok' }));
        return;
      }

      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: [], page: 1, limit: 10, total: 0 }));
    });

    await new Promise<void>((resolveListen) => {
      server.listen(0, '127.0.0.1', () => resolveListen());
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
      throw new Error('Expected TCP server address');
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolveClose) =>
      server.close(() => resolveClose()),
    );
  });

  it('runs a short benchmark and emits finite JSON metrics', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nestjs-ddd-bench-'));
    const out = join(dir, 'benchmark-results.json');

    const report = await runBenchmark({
      url: baseUrl,
      duration: 1,
      connections: 1,
      seed: 20261205,
      json: true,
      out,
      dryRun: false,
    });

    expect(report.seed).toBe(20261205);
    expect(report.scenarios).toHaveLength(3);

    const written = JSON.parse(readFileSync(out, 'utf8')) as typeof report;
    expect(written.scenarios).toHaveLength(3);
    for (const scenario of written.scenarios) {
      expect(Number.isFinite(scenario.requestsPerSec)).toBe(true);
      expect(Number.isFinite(scenario.latencyP50Ms)).toBe(true);
      expect(Number.isFinite(scenario.latencyP95Ms)).toBe(true);
      expect(Number.isFinite(scenario.latencyP99Ms)).toBe(true);
      expect(Number.isFinite(scenario.errors)).toBe(true);
      expect(Number.isFinite(scenario.non2xx)).toBe(true);
    }

    rmSync(dir, { recursive: true, force: true });
  });

  it('baseline doc and results are present and schema-conformant', () => {
    const baselineDoc = readFileSync(
      resolve(ROOT, 'docs/perf/baseline.md'),
      'utf8',
    );
    const baseline = JSON.parse(
      readFileSync(resolve(ROOT, 'benchmark-results.json'), 'utf8'),
    ) as {
      scenarios: Array<Record<string, unknown>>;
    };

    expect(baselineDoc).toContain('npm run benchmark --');
    expect(baselineDoc).toMatch(/baseline values only/i);
    expect(baseline.scenarios.length).toBeGreaterThanOrEqual(3);

    for (const scenario of baseline.scenarios) {
      for (const key of [
        'name',
        'requestsPerSec',
        'latencyP50Ms',
        'latencyP95Ms',
        'latencyP99Ms',
        'errors',
      ]) {
        expect(scenario[key]).toBeDefined();
      }
      for (const key of [
        'requestsPerSec',
        'latencyP50Ms',
        'latencyP95Ms',
        'latencyP99Ms',
        'errors',
      ]) {
        expect(Number.isFinite(Number(scenario[key]))).toBe(true);
      }
    }
  });
});
