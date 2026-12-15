import type { QueryRunner } from 'typeorm';
import { AddApiKeyMetadata1796880810000 } from './migrations/1796880810000-AddApiKeyMetadata.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddApiKeyMetadata1796880810000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddApiKeyMetadata1796880810000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddApiKeyMetadata1796880810000().name).toBe(
      'AddApiKeyMetadata1796880810000',
    );
  });

  it('adds a name and the counters to the api_keys table', async () => {
    expect(await statements()).toEqual([
      'ALTER TABLE "api_keys" ADD "name" character varying(64)',
      `ALTER TABLE "api_keys" ADD "scopes" text array NOT NULL DEFAULT '{read,write}'`,
      'ALTER TABLE "api_keys" ADD "last_used_at" timestamptz',
      'ALTER TABLE "api_keys" ADD "revoked_at" timestamptz',
    ]);
  });

  it('keeps existing keys working with both scopes', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(`DEFAULT '{read,write}'`);
  });

  it('leaves the name and the timestamps nullable', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).not.toContain('"name" character varying(64) NOT NULL');
    expect(sql).not.toContain('"last_used_at" timestamptz NOT NULL');
    expect(sql).not.toContain('"revoked_at" timestamptz NOT NULL');
  });

  it('drops the columns in reverse order on the way down', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddApiKeyMetadata1796880810000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'ALTER TABLE "api_keys" DROP COLUMN "revoked_at"',
      'ALTER TABLE "api_keys" DROP COLUMN "last_used_at"',
      'ALTER TABLE "api_keys" DROP COLUMN "scopes"',
      'ALTER TABLE "api_keys" DROP COLUMN "name"',
    ]);
  });
});
