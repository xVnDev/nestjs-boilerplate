import type { QueryRunner } from 'typeorm';
import { BackfillUserSecurityFields1796880809000 } from './migrations/1796880809000-BackfillUserSecurityFields.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new BackfillUserSecurityFields1796880809000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('BackfillUserSecurityFields1796880809000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new BackfillUserSecurityFields1796880809000().name).toBe(
      'BackfillUserSecurityFields1796880809000',
    );
  });

  it('gives every account without a locale the default', async () => {
    expect(await statements()).toContain(
      `UPDATE "users" SET "locale" = 'en' WHERE "locale" IS NULL`,
    );
  });

  it('stamps verified accounts that have no verification time', async () => {
    expect(await statements()).toContain(
      `UPDATE "users" SET "email_verified_at" = "updated_at" WHERE "email_verified" = true AND "email_verified_at" IS NULL`,
    );
  });

  it('leaves unverified accounts without a verification time', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).not.toContain('"email_verified" = false');
  });

  it('keeps the backfilled data when reverted', async () => {
    const migration = new BackfillUserSecurityFields1796880809000();

    await expect(migration.down()).resolves.toBeUndefined();
  });
});
