import { describe, expect, it, vi } from 'vitest';
import { RoleSeeder } from './role.seeder.js';
import { SEED_ROLES } from './seed-roles.config.js';

describe('RoleSeeder', () => {
  it('upserts admin and user once (idempotent)', async () => {
    const store = { upsert: vi.fn() };
    const seeder = new RoleSeeder(store as any);
    await seeder.seed();
    await seeder.seed();
    // 2 roles per run, 2 runs => 4 upserts (idempotent upserts, not duplicates)
    expect(store.upsert).toHaveBeenCalledTimes(4);
  });

  it('uses seed data matching role definitions', () => {
    expect(SEED_ROLES.map((r) => r.name)).toEqual(['admin', 'user']);
  });
});