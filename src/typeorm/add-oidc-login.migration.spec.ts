import type { QueryRunner } from 'typeorm';
import { AddOidcLogin1796880802000 } from './migrations/1796880802000-AddOidcLogin.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddOidcLogin1796880802000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddOidcLogin1796880802000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddOidcLogin1796880802000().name).toBe(
      'AddOidcLogin1796880802000',
    );
  });

  it('creates the table that holds a sign-in under way', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('CREATE TABLE "oidc_logins"');
    expect(sql).toContain('"state" character varying(64) NOT NULL');
    expect(sql).toContain('"provider" character varying(64) NOT NULL');
    expect(sql).toContain('"code_verifier" character varying(128) NOT NULL');
    expect(sql).toContain('"created_at" timestamptz NOT NULL');
    expect(sql).toContain('"expires_at" timestamptz NOT NULL');
  });

  it('keys a login by its state', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CONSTRAINT "oidc_logins_pkey" PRIMARY KEY ("state")',
    );
  });

  it('leaves the values a login may not carry nullable', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('"nonce" character varying(255),\n');
    expect(sql).toContain('"redirect_to" text,\n');
    expect(sql).toContain('"link_user_id" uuid,\n');
    expect(sql).toContain('"link_session_id" character varying(64),\n');
  });

  it('indexes the expiry the store trims on', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CREATE INDEX "oidc_logins_expires_at_idx" ON "oidc_logins" ("expires_at")',
    );
  });

  it('drops the table', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddOidcLogin1796880802000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'DROP TABLE "oidc_logins"',
    ]);
  });
});
