/**
 * @file Shared faker-backed factories for auth E2E flows.
 */

import { createSeededFaker } from '../../src/common/fixtures/seeded-faker.js';
import { User } from '../../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../../src/modules/user/domain/value-objects/sub.vo.js';

export function authFaker(seed = 1) {
  return createSeededFaker(seed);
}

export function createUserFixture(overrides: Record<string, unknown> = {}) {
  const faker = createSeededFaker(1);
  const id = (overrides.id as string) ?? faker.string.uuid();
  const email =
    (overrides.email as string) ?? faker.internet.email().toLowerCase();
  const password = (overrides.password as string) ?? 'Password123!';
  return {
    id,
    email,
    password,
    user: User.createLocal({
      id,
      sub: Sub.fromLocal(id),
      email,
      passwordHash:
        (overrides.passwordHash as string | undefined) ?? 'placeholder-hash',
      isActive:
        overrides.isActive === undefined ? true : Boolean(overrides.isActive),
      emailVerified:
        overrides.emailVerified === undefined
          ? true
          : Boolean(overrides.emailVerified),
      roles: (overrides.roles as any) ?? ['user'],
    }),
    ...overrides,
  };
}

export async function seedUserInRepository(
  users: any,
  hasher: any,
  overrides: Record<string, unknown> = {},
) {
  const faker = createSeededFaker(1);
  const id = (overrides.id as string) ?? faker.string.uuid();
  const email =
    (overrides.email as string) ?? faker.internet.email().toLowerCase();
  const password = (overrides.password as string) ?? 'Password123!';
  const hash = await hasher.hash(password);
  const user = User.createLocal({
    id,
    sub: Sub.fromLocal(id),
    email,
    passwordHash: hash,
    isActive:
      overrides.isActive === undefined ? true : Boolean(overrides.isActive),
    emailVerified:
      overrides.emailVerified === undefined
        ? true
        : Boolean(overrides.emailVerified),
    roles: (overrides.roles as any) ?? ['user'],
  });
  await users.save(user);
  return { id, email, password, user, hash };
}

export default { authFaker, createUserFixture, seedUserInRepository };
