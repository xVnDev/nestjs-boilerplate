import type { QueryRunner } from 'typeorm';
import { AddUserIdentities1796880801000 } from './migrations/1796880801000-AddUserIdentities.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddUserIdentities1796880801000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddUserIdentities1796880801000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddUserIdentities1796880801000().name).toBe(
      'AddUserIdentities1796880801000',
    );
  });

  it('creates the identities table on which the login flows depend', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('CREATE TABLE "user_identities"');
    expect(sql).toContain('"provider" character varying(64) NOT NULL');
    expect(sql).toContain('"subject" character varying(255) NOT NULL');
    expect(sql).toContain('"user_id" uuid NOT NULL');
    expect(sql).toContain('"created_at" timestamptz NOT NULL DEFAULT now()');
  });

  it('keys an identity by its provider and subject', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CONSTRAINT "user_identities_pkey" PRIMARY KEY ("provider", "subject")',
    );
  });

  it('cascades an identity from its account', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CONSTRAINT "user_identities_user_id_fkey"\n          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE',
    );
  });

  it('indexes the account the identities are listed by', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CREATE INDEX "user_identities_user_id_idx" ON "user_identities" ("user_id")',
    );
  });

  it('drops the table', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddUserIdentities1796880801000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'DROP TABLE "user_identities"',
    ]);
  });
});
