/**
 * @file CLI entry point for seeding roles.
 */

import { RoleSeeder } from './role.seeder.js';

async function main(): Promise<void> {
  const store = {
    upsert: (name: string, permissions: readonly string[]) => {
      console.log(`Seeded role ${name} with ${permissions.join(', ')}`);
    },
  };
  const seeder = new RoleSeeder(store);
  await seeder.seed(store);
}

void main();
