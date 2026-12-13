import type { QueryRunner } from 'typeorm';
import { AddApiKeys1796880804000 } from './migrations/1796880804000-AddApiKeys.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddApiKeys1796880804000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddApiKeys1796880804000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddApiKeys1796880804000().name).toBe('AddApiKeys1796880804000');
  });

  it('creates the table that holds the issued keys', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('CREATE TABLE "api_keys"');
    expect(sql).toContain('"id" text NOT NULL');
    expect(sql).toContain('"user_id" uuid NOT NULL');
    expect(sql).toContain('"hash" text NOT NULL');
    expect(sql).toContain('"created_at" timestamptz NOT NULL');
    expect(sql).toContain('"expires_at" timestamptz NOT NULL');
  });

  it('keys a key by its public id', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id")');
  });

  it('removes keys with their account', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CONSTRAINT "api_keys_user_id_fkey" FOREIGN KEY ("user_id")\n          REFERENCES "users" ("id") ON DELETE CASCADE',
    );
  });

  it('stores no column for the secret itself', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('"hash" text NOT NULL');
    expect(sql).not.toContain('"key"');
    expect(sql).not.toContain('"secret"');
  });

  it('indexes the account the keys are listed by', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CREATE INDEX "api_keys_user_id_idx" ON "api_keys" ("user_id")',
    );
  });

  it('issues no other statement than the table and its index', async () => {
    const sql = await statements();

    expect(sql).toHaveLength(2);
  });

  it('drops the table', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddApiKeys1796880804000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'DROP TABLE "api_keys"',
    ]);
  });
});
