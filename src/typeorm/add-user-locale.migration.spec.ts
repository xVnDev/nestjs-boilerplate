import type { QueryRunner } from 'typeorm';
import { AddUserLocale1796880807000 } from './migrations/1796880807000-AddUserLocale.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddUserLocale1796880807000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddUserLocale1796880807000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddUserLocale1796880807000().name).toBe(
      'AddUserLocale1796880807000',
    );
  });

  it('adds the nullable locale to the users table', async () => {
    const sql = await statements();

    expect(sql).toEqual(['ALTER TABLE "users" ADD "locale" varchar(16)']);
  });

  it('drops the column on the way down', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddUserLocale1796880807000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'ALTER TABLE "users" DROP COLUMN "locale"',
    ]);
  });
});
