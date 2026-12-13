import type { QueryRunner } from 'typeorm';
import { AddPasswordChangedAt1796880805000 } from './migrations/1796880805000-AddPasswordChangedAt.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddPasswordChangedAt1796880805000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddPasswordChangedAt1796880805000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddPasswordChangedAt1796880805000().name).toBe(
      'AddPasswordChangedAt1796880805000',
    );
  });

  it('adds the nullable timestamp to the users table', async () => {
    const sql = await statements();

    expect(sql).toEqual([
      'ALTER TABLE "users" ADD "password_changed_at" timestamptz',
    ]);
  });

  it('drops the column on the way down', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddPasswordChangedAt1796880805000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'ALTER TABLE "users" DROP COLUMN "password_changed_at"',
    ]);
  });
});
