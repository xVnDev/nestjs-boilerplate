import type { QueryRunner } from 'typeorm';
import { AddPasskeys1796880803000 } from './migrations/1796880803000-AddPasskeys.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddPasskeys1796880803000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddPasskeys1796880803000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddPasskeys1796880803000().name).toBe(
      'AddPasskeys1796880803000',
    );
  });

  it('creates the table that holds registered passkeys', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('CREATE TABLE "passkeys"');
    expect(sql).toContain('"id" character varying(255) NOT NULL');
    expect(sql).toContain('"user_id" uuid NOT NULL');
    expect(sql).toContain('"user_handle" character varying(128) NOT NULL');
    expect(sql).toContain('"public_key" text NOT NULL');
    expect(sql).toContain('"algorithm" character varying(16) NOT NULL');
    expect(sql).toContain('"counter" bigint NOT NULL');
    expect(sql).toContain('"created_at" timestamptz NOT NULL');
  });

  it('keys a passkey by its id', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('CONSTRAINT "passkeys_pkey" PRIMARY KEY ("id")');
  });

  it('removes passkeys with their account', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CONSTRAINT "passkeys_user_id_fkey" FOREIGN KEY ("user_id")\n          REFERENCES "users" ("id") ON DELETE CASCADE',
    );
  });

  it('leaves the values a passkey may not carry nullable', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('"transports" text array,\n');
    expect(sql).toContain('"last_used_at" timestamptz,\n');
  });

  it('indexes the account a passkey belongs to', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CREATE INDEX "passkeys_user_id_idx" ON "passkeys" ("user_id")',
    );
  });

  it('creates the table that holds the challenges in flight', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('CREATE TABLE "passkey_challenges"');
    expect(sql).toContain('"id" character varying(64) NOT NULL');
    expect(sql).toContain('"type" character varying(16) NOT NULL');
    expect(sql).toContain('"created_at" timestamptz NOT NULL');
    expect(sql).toContain('"expires_at" timestamptz NOT NULL');
  });

  it('keys a challenge by its id', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CONSTRAINT "passkey_challenges_pkey" PRIMARY KEY ("id")',
    );
  });

  it('leaves the values a challenge may not carry nullable', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain('"user_id" uuid,\n');
    expect(sql).toContain('"user_handle" character varying(128),\n');
  });

  it('removes challenges with their account', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CONSTRAINT "passkey_challenges_user_id_fkey" FOREIGN KEY ("user_id")\n          REFERENCES "users" ("id") ON DELETE CASCADE',
    );
  });

  it('indexes the expiry the store trims on', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CREATE INDEX "passkey_challenges_expires_at_idx" ON "passkey_challenges" ("expires_at")',
    );
  });

  it('drops the tables in the reverse order they are created', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddPasskeys1796880803000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'DROP TABLE "passkey_challenges"',
      'DROP TABLE "passkeys"',
    ]);
  });
});
