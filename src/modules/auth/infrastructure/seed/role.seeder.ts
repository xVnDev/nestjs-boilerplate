/**
 * @file Idempotent role seeder.
 */

import { Injectable, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { SEED_ROLES } from './seed-roles.config.js';

export interface RoleStore {
  upsert?(
    name: string,
    permissions: readonly string[],
  ): Promise<unknown> | void;
  save?(role: {
    name: string;
    permissions: readonly string[];
  }): Promise<unknown> | void;
  create?(role: {
    name: string;
    permissions: readonly string[];
  }): Promise<unknown> | void;
  set?(name: string, permissions: readonly string[]): Promise<unknown> | void;
}

@Injectable()
export class RoleSeeder implements OnApplicationBootstrap {
  public constructor(@Optional() private readonly store?: RoleStore) {}

  public async seed(store?: RoleStore): Promise<void> {
    const target = store ?? this.store;
    for (const role of SEED_ROLES) {
      await this.upsert(target, role.name, [...role.permissions]);
    }
  }

  public async run(store?: RoleStore): Promise<void> {
    return this.seed(store);
  }

  public async execute(store?: RoleStore): Promise<void> {
    return this.seed(store);
  }

  public async onApplicationBootstrap(): Promise<void> {
    if (this.store) {
      await this.seed(this.store);
    }
  }

  private async upsert(
    store: RoleStore | undefined,
    name: string,
    permissions: string[],
  ): Promise<void> {
    if (!store) return;
    if (typeof store.upsert === 'function') {
      try {
        await (store as any).upsert(name, permissions);
      } catch {
        await (store as any).upsert({ name, permissions });
      }
      return;
    }
    if (typeof store.save === 'function') {
      await store.save({ name, permissions });
      return;
    }
    if (typeof store.create === 'function') {
      await store.create({ name, permissions });
      return;
    }
    if (typeof store.set === 'function') {
      await store.set(name, permissions);
      return;
    }
  }

  public static seedData = SEED_ROLES;
  public static async seedStatic(store: RoleStore): Promise<void> {
    const seeder = new RoleSeeder(store);
    await seeder.seed(store);
  }
}
