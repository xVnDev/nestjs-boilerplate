/**
 * @file Unit tests for field encryption migration.
 */

import { describe, expect, it, vi } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { FieldEncryption1795719746302 } from './1795719746302-FieldEncryption.js';

const KEY = Buffer.alloc(32, 1).toString('base64');

function env(fn: () => Promise<void>) {
  const saved = { ...process.env };
  process.env.ENCRYPTION_ACTIVE_KID = 'v1';
  process.env.ENCRYPTION_KEYS = JSON.stringify([{ kid: 'v1', key: KEY }]);
  process.env.ENCRYPTION_BLIND_INDEX_KEY = KEY;
  return fn().finally(() => {
    process.env = saved as NodeJS.ProcessEnv;
  });
}

describe('FieldEncryption1795719746302', () => {
  it('adds blind index, backfills encrypted email, and drops unique email constraint on up', async () => {
    await env(async () => {
      const rows = [{ id: 'u1', email: 'alice@example.com', emailBlindIndex: null }];
      const query = vi.fn(async (sql: string) => {
        if (sql.includes('WHERE "emailBlindIndex" IS NULL LIMIT 100')) {
          return rows.splice(0, 1);
        }
        return undefined;
      });
      const migration = new FieldEncryption1795719746302();
      await migration.up({ query } as unknown as QueryRunner);

      const calls = query.mock.calls.map((c) => String(c[0]));
      expect(calls.some((s) => s.includes('ADD COLUMN IF NOT EXISTS "emailBlindIndex"'))).toBe(true);
      expect(calls.some((s) => s.includes('UPDATE "users" SET "email" = $1, "emailBlindIndex" = $2'))).toBe(true);
      expect(calls.some((s) => s.includes('DROP CONSTRAINT IF EXISTS "UQ_users_email"'))).toBe(true);
      expect(calls.some((s) => s.includes('CREATE UNIQUE INDEX IF NOT EXISTS "UQ_users_email_blind_index"'))).toBe(true);

      const update = query.mock.calls.find(
        (c: unknown[]) => String(c[0]).includes('UPDATE "users" SET "email" = $1'),
      ) as [string, unknown[]] | undefined;
      expect(update?.[1]?.[0]).toContain('"kid":"v1"');
      expect(update?.[1]?.[0]).not.toContain('alice@example.com');
      expect(String(update?.[1]?.[1])).toMatch(/^[a-f0-9]{64}$/);
    });
  });

  it('decrypts emails and restores unique email constraint on down', async () => {
    await env(async () => {
      const encrypted = await (async () => {
        const { randomBytes, createCipheriv, createHmac } = await import('node:crypto');
        const key = Buffer.from(KEY, 'base64');
        const iv = randomBytes(12);
        const cipher = createCipheriv('aes-256-gcm', key, iv);
        cipher.setAAD(Buffer.from(`v1:${iv.toString('base64')}`, 'utf8'));
        const ciphertext = Buffer.concat([cipher.update('alice@example.com', 'utf8'), cipher.final()]);
        return JSON.stringify({
          kid: 'v1',
          iv: iv.toString('base64'),
          authTag: cipher.getAuthTag().toString('base64'),
          ciphertext: ciphertext.toString('base64'),
        });
      })();
      const rows = [{ id: 'u1', email: encrypted }];
      const query = vi.fn(async (sql: string) => {
        if (sql.includes("WHERE \"email\" LIKE '{%' LIMIT 100")) return rows.splice(0, 1);
        return undefined;
      });
      await new FieldEncryption1795719746302().down({ query } as unknown as QueryRunner);
      const update = query.mock.calls.find(
        (c: unknown[]) =>
          String(c[0]).includes('UPDATE "users" SET "email" = $1 WHERE "id" = $2'),
      ) as [string, unknown[]] | undefined;
      expect(update?.[1]).toEqual(['alice@example.com', 'u1']);
      const calls = query.mock.calls.map((c) => String(c[0]));
      expect(calls.some((s) => s.includes('DROP INDEX IF EXISTS "public"."UQ_users_email_blind_index"'))).toBe(true);
      expect(calls.some((s) => s.includes('ADD CONSTRAINT "UQ_users_email" UNIQUE ("email")'))).toBe(true);
    });
  });
});
