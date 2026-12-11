import type { QueryRunner } from 'typeorm';
import { InitAuth1796880798000 } from './migrations/1796880798000-InitAuth.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new InitAuth1796880798000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('InitAuth1796880798000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new InitAuth1796880798000().name).toBe('InitAuth1796880798000');
  });

  it('creates the accounts table first, on which the rest depend', async () => {
    const [users] = await statements();

    expect(users).toContain('CREATE TABLE "users"');
    expect(users).toContain('"id" uuid NOT NULL DEFAULT uuidv7()');
    expect(users).toContain('"deleted_at" timestamptz');
    expect(users).toContain('"email" character varying(320) NOT NULL');
    expect(users).toContain("DEFAULT '{customer}'");
  });

  it('creates every table the auth store writes', async () => {
    const sql = (await statements()).join('\n');

    for (const table of [
      'sessions',
      'refresh_token_families',
      'refresh_tokens',
      'email_tokens',
    ]) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }
  });

  it('indexes the columns the store filters and trims on', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CREATE UNIQUE INDEX "users_email_key" ON "users" ("email") WHERE "deleted_at" IS NULL',
    );
    expect(sql).toContain('"sessions_expires_at_idx"');
    expect(sql).toContain('"refresh_tokens_family_expires_at_idx"');
    expect(sql).toContain('"email_tokens_expires_at_idx"');
  });

  it('drops every table in reverse dependency order', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new InitAuth1796880798000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'DROP TABLE "email_tokens"',
      'DROP TABLE "refresh_tokens"',
      'DROP TABLE "refresh_token_families"',
      'DROP TABLE "sessions"',
      'DROP TABLE "users"',
    ]);
  });
});
