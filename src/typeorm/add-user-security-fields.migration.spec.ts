import type { QueryRunner } from 'typeorm';
import { AddUserSecurityFields1796880808000 } from './migrations/1796880808000-AddUserSecurityFields.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddUserSecurityFields1796880808000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddUserSecurityFields1796880808000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddUserSecurityFields1796880808000().name).toBe(
      'AddUserSecurityFields1796880808000',
    );
  });

  it('adds the missing security fields as nullable columns', async () => {
    expect(await statements()).toEqual([
      'ALTER TABLE "users" ADD "last_login_at" timestamptz',
      'ALTER TABLE "users" ADD "disabled_at" timestamptz',
      'ALTER TABLE "users" ADD "email_verified_at" timestamptz',
    ]);
  });

  it('does not re-add columns that earlier migrations introduced', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).not.toContain('"locale"');
    expect(sql).not.toContain('"password_changed_at"');
  });

  it('drops the columns in reverse order on the way down', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddUserSecurityFields1796880808000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'ALTER TABLE "users" DROP COLUMN "email_verified_at"',
      'ALTER TABLE "users" DROP COLUMN "disabled_at"',
      'ALTER TABLE "users" DROP COLUMN "last_login_at"',
    ]);
  });
});
