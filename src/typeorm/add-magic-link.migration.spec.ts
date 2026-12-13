import type { QueryRunner } from 'typeorm';
import { AddMagicLink1796880800000 } from './migrations/1796880800000-AddMagicLink.js';

const statements = async () => {
  const query = vi.fn().mockResolvedValue(undefined);
  const migration = new AddMagicLink1796880800000();

  await migration.up({ query } as unknown as QueryRunner);

  return query.mock.calls.map(([sql]) => sql as string);
};

describe('AddMagicLink1796880800000', () => {
  it('gives the migration the class-name suffix TypeORM records', () => {
    expect(new AddMagicLink1796880800000().name).toBe(
      'AddMagicLink1796880800000',
    );
  });

  it('creates every table that holds a magic link flow', async () => {
    const sql = (await statements()).join('\n');

    for (const table of ['magic_links', 'magic_link_codes', 'handoffs']) {
      expect(sql).toContain(`CREATE TABLE "${table}"`);
    }
  });

  it('cascades a handoff from its account', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CONSTRAINT "handoffs_user_id_fkey"\n          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE',
    );
  });

  it('indexes the columns the store filters and trims on', async () => {
    const sql = (await statements()).join('\n');

    expect(sql).toContain(
      'CREATE INDEX "magic_links_email_idx" ON "magic_links" ("email")',
    );
    expect(sql).toContain(
      'CREATE INDEX "magic_links_expires_at_idx" ON "magic_links" ("expires_at")',
    );
    expect(sql).toContain(
      'CREATE INDEX "magic_link_codes_key_idx" ON "magic_link_codes" ("key")',
    );
    expect(sql).toContain(
      'CREATE INDEX "magic_link_codes_link_id_idx" ON "magic_link_codes" ("link_id")',
    );
    expect(sql).toContain(
      'CREATE INDEX "magic_link_codes_email_idx" ON "magic_link_codes" ("email")',
    );
    expect(sql).toContain(
      'CREATE INDEX "magic_link_codes_expires_at_idx" ON "magic_link_codes" ("expires_at")',
    );
    expect(sql).toContain(
      'CREATE INDEX "handoffs_user_id_idx" ON "handoffs" ("user_id")',
    );
    expect(sql).toContain(
      'CREATE INDEX "handoffs_expires_at_idx" ON "handoffs" ("expires_at")',
    );
  });

  it('drops every table in reverse dependency order', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddMagicLink1796880800000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query.mock.calls.map(([sql]) => sql)).toEqual([
      'DROP TABLE "handoffs"',
      'DROP TABLE "magic_link_codes"',
      'DROP TABLE "magic_links"',
    ]);
  });
});
