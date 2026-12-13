import type { QueryRunner } from 'typeorm';
import { AddMfa1796880799000 } from './migrations/1796880799000-AddMfa.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddMfa1796880799000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddMfa1796880799000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddMfa1796880799000().name).toBe('AddMfa1796880799000');
  });

  it('creates every table that holds the MFA state', async () => {
    const sql = (await statements()).join('\n');

    for (const table of [
      'mfa_authenticators',
      'mfa_recovery_codes',
      'mfa_failures',
    ]) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }
  });

  it('cascades every table from its account', async () => {
    const sql = (await statements()).join('\n');

    for (const table of [
      'mfa_authenticators',
      'mfa_recovery_codes',
      'mfa_failures',
    ]) {
      expect(sql).toContain(
        `CONSTRAINT "${table}_user_id_fkey"\n          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE`,
      );
    }
  });

  it('keeps one authenticator per account, keyed by user', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CONSTRAINT "mfa_authenticators_pkey" PRIMARY KEY ("user_id")',
    );
    expect(sql).toContain(
      'CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY ("user_id", "code_hash")',
    );
  });

  it('indexes the failures the attempt limiter counts', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CREATE INDEX "mfa_failures_user_id_failed_at_idx" ON "mfa_failures" ("user_id", "failed_at")',
    );
    expect(sql).toContain(
      'CREATE INDEX "mfa_failures_failed_at_idx" ON "mfa_failures" ("failed_at")',
    );
  });

  it('drops every table in reverse dependency order', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddMfa1796880799000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'DROP TABLE "mfa_failures"',
      'DROP TABLE "mfa_recovery_codes"',
      'DROP TABLE "mfa_authenticators"',
    ]);
  });
});
