/**
 * @file Tests for .env.production.example (P10-01c).
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '..');
const envExample = readFileSync(
  resolve(ROOT, '.env.production.example'),
  'utf8',
);

function entries(content: string): Array<[string, string]> {
  return content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#'))
    .map((line) => {
      const idx = line.indexOf('=');
      return [line.slice(0, idx), line.slice(idx + 1)] as [string, string];
    });
}

describe('.env.production.example', () => {
  it('contains only placeholder values (no real credentials)', () => {
    const values = entries(envExample).map(([, v]) => v);
    for (const value of values) {
      expect(value).not.toMatch(/^sk_live_/);
      expect(value).not.toMatch(/^ghp_/);
      expect(value).not.toMatch(/^AKIA/);
      expect(value).not.toMatch(/-----BEGIN (RSA |EC )?PRIVATE KEY-----/);
    }
  });

  it('marks secret-like keys as replace_me placeholders', () => {
    const map = new Map(entries(envExample));
    for (const key of [
      'POSTGRES_PASSWORD',
      'REDIS_PASSWORD',
      'METRICS_AUTH_TOKEN',
      'JWT_KID',
      'ENCRYPTION_BLIND_INDEX_KEY',
    ]) {
      expect(map.get(key)).toMatch(/replace_me/i);
    }
  });

  it('keeps DATABASE_URL/CACHE_REDIS_URL aligned with placeholder credentials', () => {
    const map = new Map(entries(envExample));
    expect(map.get('DATABASE_URL')).toContain('replace_me_db_password');
    expect(map.get('CACHE_REDIS_URL')).toContain('replace_me_redis_password');
    expect(map.get('REDIS_URL')).toContain('replace_me_redis_password');
  });
});
