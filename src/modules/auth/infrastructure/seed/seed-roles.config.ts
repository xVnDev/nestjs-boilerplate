/**
 * @file Seed data for the admin and user roles.
 */

export interface SeedRole {
  readonly name: string;
  readonly permissions: readonly string[];
}

export const SEED_ROLES: readonly SeedRole[] = [
  { name: 'admin', permissions: ['user:read', 'user:write', 'user:delete'] },
  { name: 'user', permissions: ['user:read'] },
];

export const seedRolesConfig = {
  roles: SEED_ROLES,
};
