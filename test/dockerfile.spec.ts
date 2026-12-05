/**
 * @file Tests for the production Dockerfile (P10-01a/b).
 * Asserts multi-stage structure, non-root runtime, and absence of baked secrets.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const dockerfile = readFileSync(resolve(ROOT, 'Dockerfile'), 'utf8');

function envLines(content: string): string[] {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^ENV\s+/i.test(line));
}

describe('Dockerfile (production)', () => {
  it('defines deps, build and runtime stages', () => {
    expect(dockerfile).toMatch(/^FROM\s+\S+\s+AS\s+deps\s*$/im);
    expect(dockerfile).toMatch(/^FROM\s+\S+\s+AS\s+build\s*$/im);
    expect(dockerfile).toMatch(/^FROM\s+\S+\s+AS\s+runtime\s*$/im);
  });

  it('runs the runtime image as a non-root user', () => {
    expect(dockerfile).toMatch(/^USER\s+app\s*$/im);
    expect(dockerfile).not.toMatch(/^USER\s+root\s*$/im);
  });

  it('does not copy .env files into the image', () => {
    expect(dockerfile).not.toMatch(/COPY[^\n]*\.env/i);
  });

  it('installs packages with lifecycle scripts disabled', () => {
    const npmCiLines = dockerfile
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => /^RUN\s+npm ci\b/.test(line));

    expect(npmCiLines.length).toBeGreaterThan(0);
    for (const line of npmCiLines) {
      expect(line).toMatch(/--ignore-scripts\b/);
    }
  });

  it('does not bake secrets via ENV or ARG', () => {
    const lines = dockerfile.split(/\r?\n/).map((line) => line.trim());
    const secretPattern =
      /(SECRET|PASSWORD|PRIVATE_KEY|API_KEY|TOKEN|DATABASE_URL|REDIS_URL|SMTP_PASS|CREDENTIAL)/i;

    for (const line of lines) {
      if (/^(ENV|ARG)\s+/i.test(line)) {
        expect(line).not.toMatch(secretPattern);
      }
    }

    // Only the non-sensitive NODE_ENV is allowed as an ENV in the runtime image.
    const envs = envLines(dockerfile);
    expect(envs).toEqual(['ENV NODE_ENV=production']);
  });

  it('uses a non-secret build arg for version metadata only', () => {
    const argLines = dockerfile
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => /^ARG\s+/i.test(line));
    expect(argLines).toEqual(['ARG APP_VERSION=dev']);
  });

  it('starts the compiled app', () => {
    expect(dockerfile).toMatch(/^CMD\s+\["node",\s*"dist\/main\.js"\]\s*$/im);
  });

  it('defines a HEALTHCHECK that targets the health script', () => {
    expect(dockerfile).toMatch(/^HEALTHCHECK\b/im);
    expect(dockerfile).toContain('scripts/docker-healthcheck.mjs');
  });
});
