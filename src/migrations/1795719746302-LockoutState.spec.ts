/**
 * @file Unit tests for lockout state migration.
 */

import { describe, expect, it, vi } from 'vitest';
import { LockoutState1795719746302 } from './1795719746302-LockoutState.js';

describe('LockoutState1795719746302', () => {
  it('adds and drops lockout columns', async () => {
    const query = vi.fn(async () => undefined);
    const migration = new LockoutState1795719746302();
    await migration.up({ query } as any);
    await migration.down({ query } as any);
    const sql = (query.mock.calls as any[]).map((c: any[]) => String(c[0]));
    expect(sql.some((s) => s.includes('failedLoginAttempts'))).toBe(true);
    expect(sql.some((s) => s.includes('lockoutLevel'))).toBe(true);
    expect(sql.some((s) => s.includes('lockedUntil'))).toBe(true);
    expect(sql.some((s) => s.includes('temporaryLockCount'))).toBe(true);
    expect(
      sql.some((s) => s.includes('DROP COLUMN IF EXISTS "temporaryLockCount"')),
    ).toBe(true);
  });
});
