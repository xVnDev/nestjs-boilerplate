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
    expect(RoleSeeder.seedData.map((r) => r.name)).toEqual(['admin', 'user']);
    expect(RoleSeeder.seedData).toBe(SEED_ROLES);
  });

  it('seeds using an explicitly provided store', async () => {
    const store = { upsert: vi.fn() };
    const seeder = new RoleSeeder();
    await seeder.seed(store as any);
    expect(store.upsert).toHaveBeenCalledTimes(SEED_ROLES.length);
  });

  it('does nothing when no store is available', async () => {
    const seeder = new RoleSeeder();
    await expect(seeder.seed()).resolves.toBeUndefined();
  });

  it('run and execute delegate to seed', async () => {
    const store = { upsert: vi.fn() };
    const seeder = new RoleSeeder(store as any);
    await seeder.run();
    await seeder.execute(store as any);
    expect(store.upsert).toHaveBeenCalledTimes(SEED_ROLES.length * 2);
  });

  it('onApplicationBootstrap seeds when a store is present', async () => {
    const store = { upsert: vi.fn() };
    const seeder = new RoleSeeder(store as any);
    await seeder.onApplicationBootstrap();
    expect(store.upsert).toHaveBeenCalledTimes(SEED_ROLES.length);
  });

  it('onApplicationBootstrap is a no-op without a store', async () => {
    const seeder = new RoleSeeder();
    await expect(seeder.onApplicationBootstrap()).resolves.toBeUndefined();
  });

  it('falls back to object-form upsert when positional call throws', async () => {
    const upsert = vi.fn();
    upsert
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(undefined);
    const store = { upsert };
    const seeder = new RoleSeeder(store as any);
    await seeder.seed();
    expect(upsert).toHaveBeenCalledTimes(SEED_ROLES.length * 2);
  });

  it('uses the save adapter', async () => {
    const store = { save: vi.fn() };
    const seeder = new RoleSeeder(store as any);
    await seeder.seed();
    expect(store.save).toHaveBeenCalledTimes(SEED_ROLES.length);
    expect(store.save).toHaveBeenCalledWith({
      name: 'admin',
      permissions: ['user:read', 'user:write', 'user:delete'],
    });
  });

  it('uses the create adapter', async () => {
    const store = { create: vi.fn() };
    const seeder = new RoleSeeder(store as any);
    await seeder.seed();
    expect(store.create).toHaveBeenCalledTimes(SEED_ROLES.length);
    expect(store.create).toHaveBeenCalledWith({
      name: 'user',
      permissions: ['user:read'],
    });
  });

  it('uses the set adapter', async () => {
    const store = { set: vi.fn() };
    const seeder = new RoleSeeder(store as any);
    await seeder.seed();
    expect(store.set).toHaveBeenCalledTimes(SEED_ROLES.length);
    expect(store.set).toHaveBeenCalledWith('admin', [
      'user:read',
      'user:write',
      'user:delete',
    ]);
  });

  it('does nothing for a store exposing no supported method', async () => {
    const store = {};
    const seeder = new RoleSeeder(store as any);
    await expect(seeder.seed()).resolves.toBeUndefined();
  });

  it('seeds via the static helper', async () => {
    const store = { upsert: vi.fn() };
    await RoleSeeder.seedStatic(store as any);
    expect(store.upsert).toHaveBeenCalledTimes(SEED_ROLES.length);
  });

  it('prefers upsert over other methods when multiple are present', async () => {
    const store = {
      upsert: vi.fn(),
      save: vi.fn(),
      create: vi.fn(),
      set: vi.fn(),
    };
    const seeder = new RoleSeeder(store as any);
    await seeder.seed();
    expect(store.upsert).toHaveBeenCalledTimes(SEED_ROLES.length);
    expect(store.save).not.toHaveBeenCalled();
    expect(store.create).not.toHaveBeenCalled();
    expect(store.set).not.toHaveBeenCalled();
  });
});
