/**
 * @file Unit tests for .dockerignore (P10-01b).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const dockerignore = readFileSync(resolve(ROOT, '.dockerignore'), 'utf8');

function lines(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'));
}

describe('.dockerignore', () => {
  it('excludes env files and keeps only the placeholder example', () => {
    const entries = lines(dockerignore);
    expect(entries).toContain('.env');
    expect(entries).toContain('.env.*');
    expect(entries).toContain('!.env.production.example');
  });

  it('excludes build context noise and sensitive/local artifacts', () => {
    const entries = lines(dockerignore);
    for (const required of [
      '.git',
      'node_modules',
      'test',
      'coverage',
      '.opencode',
      'keys',
      '*.pem',
      '*.key',
    ]) {
      expect(entries).toContain(required);
    }
  });

  it('can be read through a mocked fs for negative assertions', () => {
    const reader = vi.fn(() => dockerignore);
    const content = reader();
    const entries = lines(content);
    expect(reader).toHaveBeenCalledTimes(1);
    expect(entries).not.toContain('!.env');
    expect(entries).not.toContain('.env.production');
  });
});
