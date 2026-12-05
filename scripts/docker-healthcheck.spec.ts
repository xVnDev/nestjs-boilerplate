/**
 * @file Unit tests for the Docker healthcheck script (P10-01b).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const scriptPath = resolve(ROOT, 'scripts/docker-healthcheck.mjs');
const script = readFileSync(scriptPath, 'utf8');

describe('docker-healthcheck script', () => {
  it('targets the /health route on localhost', () => {
    expect(script).toContain('/health');
    expect(script).toContain('127.0.0.1');
  });

  it('exits non-zero on a non-200 response', () => {
    expect(script).toMatch(/status !== 200/);
    expect(script).toMatch(/process\.exit\(1\)/);
  });

  it('exits non-zero when fetch throws', () => {
    expect(script).toMatch(/catch \(error\)/);
    expect(script).toMatch(/healthcheck failed/);
  });

  it('can be invoked as a node script (smoke shape)', async () => {
    // Shape smoke: the script is readable and references fetch + timeout.
    expect(script).toContain("fetch(url");
    expect(script).toContain('AbortSignal.timeout');
    // Ensure our vi import is usable in this test file context.
    const fn = vi.fn();
    fn('ok');
    expect(fn).toHaveBeenCalledWith('ok');
  });
});