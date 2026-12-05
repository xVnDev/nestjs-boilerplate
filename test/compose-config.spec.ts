/**
 * @file Tests for docker-compose.prod.yml (P10-01c).
 * Asserts runtime-secret wiring, no hard-coded credentials, and health ordering.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const compose = readFileSync(resolve(ROOT, 'docker-compose.prod.yml'), 'utf8');

describe('docker-compose.prod.yml', () => {
  it('uses env_file for runtime secret injection', () => {
    expect(compose).toMatch(/env_file:/);
    expect(compose).toContain('.env.production');
  });

  it('does not contain hard-coded credential values', () => {
    // No literal password assignments (only variable references are allowed).
    expect(compose).not.toMatch(
      /PASSWORD\s*[:=]\s*["']?(?!\$\{)[A-Za-z0-9._-]{8,}/i,
    );
    expect(compose).not.toMatch(
      /SECRET\s*[:=]\s*["']?(?!\$\{)[A-Za-z0-9._-]{8,}/i,
    );
    expect(compose).not.toMatch(
      /TOKEN\s*[:=]\s*["']?(?!\$\{)[A-Za-z0-9._-]{8,}/i,
    );
    // Postgres password must be a variable reference, not a literal.
    expect(compose).toMatch(/POSTGRES_PASSWORD:\s*\$\{POSTGRES_PASSWORD\}/);
    expect(compose).toMatch(/REDIS_PASSWORD/);
  });

  it('wires healthcheck and dependency ordering for app startup', () => {
    expect(compose).toMatch(/healthcheck:/);
    expect(compose).toMatch(/depends_on:/);
    expect(compose).toMatch(/condition:\s*service_healthy/);
    expect(compose).toContain('scripts/docker-healthcheck.mjs');
  });

  it('keeps data in named volumes and does not mount source code', () => {
    expect(compose).toMatch(/postgres_data:/);
    expect(compose).toMatch(/redis_data:/);
    expect(compose).not.toMatch(/\.:\/app/);
    expect(compose).not.toMatch(/\.\/src:\/app/);
  });

  it('does not embed .env file contents or COPY secrets', () => {
    expect(compose).not.toMatch(/COPY\s+\.env/);
    expect(compose).not.toMatch(/DATABASE_URL\s*[:=]\s*postgres:\/\/[^$]/);
  });
});
