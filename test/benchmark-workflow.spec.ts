/**
 * @file Tests for benchmark workflow (P10-03b).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const workflowPath = resolve(ROOT, '.github/workflows/benchmark.yml');
const workflow = readFileSync(workflowPath, 'utf8');

describe('benchmark workflow (P10-03b)', () => {
  it('runs on ubuntu-latest with required actions', () => {
    expect(workflow).toContain('runs-on: ubuntu-latest');
    expect(workflow).toContain('actions/checkout@v6');
    expect(workflow).toContain('actions/setup-node@v7');
    expect(workflow).toContain("node-version: 'lts/*'");
  });

  it('is informational/non-blocking', () => {
    expect(workflow).toContain('continue-on-error: true');
    expect(workflow).toMatch(/Benchmark \(informational\)/);
  });

  it('runs benchmark in json mode and uploads results', () => {
    expect(workflow).toContain(
      'npm run benchmark -- --duration 5 --json --dry-run --out benchmark-results.json',
    );
    expect(workflow).toContain('actions/upload-artifact@v4');
    expect(workflow).toContain('benchmark-results.json');
  });

  it('can be parsed via mocked loader for workflow assertions', () => {
    const load = vi.fn(() => workflow);
    const content = load();
    expect(load).toHaveBeenCalledTimes(1);
    expect(content).toContain('name: Benchmark');
    expect(content).toContain('jobs:');
  });
});
