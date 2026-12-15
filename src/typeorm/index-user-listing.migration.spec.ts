import type { QueryRunner } from 'typeorm';
import { IndexUserListing1796880811000 } from './migrations/1796880811000-IndexUserListing.js';

describe('IndexUserListing1796880811000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new IndexUserListing1796880811000().name).toBe(
      'IndexUserListing1796880811000',
    );
  });

  it('indexes the account listing by creation time and id', async () => {
    const query = vi.fn().mockResolvedValue(undefined);

    await new IndexUserListing1796880811000().up({
      query,
    } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledWith(
      `CREATE INDEX "users_created_at_id_idx" ON "users" ("created_at", "id")`,
    );
  });

  it('drops the index on the way down', async () => {
    const query = vi.fn().mockResolvedValue(undefined);

    await new IndexUserListing1796880811000().down({
      query,
    } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledWith(`DROP INDEX "users_created_at_id_idx"`);
  });

  it('creates and drops the same index in one up/down cycle', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new IndexUserListing1796880811000();
    const runner = { query } as unknown as QueryRunner;

    await migration.up(runner);
    await migration.down(runner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      `CREATE INDEX "users_created_at_id_idx" ON "users" ("created_at", "id")`,
      `DROP INDEX "users_created_at_id_idx"`,
    ]);
  });
});
