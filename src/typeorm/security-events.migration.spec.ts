import type { QueryRunner } from 'typeorm';
import { SecurityEvents1796880806000 } from './migrations/1796880806000-SecurityEvents.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new SecurityEvents1796880806000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('SecurityEvents1796880806000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new SecurityEvents1796880806000().name).toBe(
      'SecurityEvents1796880806000',
    );
  });

  it('creates the audit table with a nullable account and the client columns', async () => {
    const [create] = await statements();

    expect(create).toContain('CREATE TABLE "security_events"');
    expect(create).toContain('"id" uuid NOT NULL DEFAULT uuidv7()');
    expect(create).toContain('"user_id" uuid');
    expect(create).not.toContain('"user_id" uuid NOT NULL');
    expect(create).toContain('"type" text NOT NULL');
    expect(create).toContain('"ip" inet');
    expect(create).toContain('"user_agent" text');
    expect(create).toContain('"metadata" jsonb');
    expect(create).toContain('"created_at" timestamptz NOT NULL DEFAULT now()');
  });

  it('keeps the trail when the account goes', async () => {
    const [create] = await statements();

    expect(create).toContain('"security_events_user_id_fkey"');
    expect(create).toContain('ON DELETE SET NULL');
  });

  it('indexes the per-user history and the retention scan', async () => {
    const sql = await statements();

    expect(sql).toContain(
      'CREATE INDEX "security_events_user_id_created_at_idx"\n         ON "security_events" ("user_id", "created_at")',
    );
    expect(sql).toContain(
      'CREATE INDEX "security_events_created_at_idx"\n         ON "security_events" ("created_at")',
    );
  });

  it('drops the table on the way down', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new SecurityEvents1796880806000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'DROP TABLE "security_events"',
    ]);
  });
});
