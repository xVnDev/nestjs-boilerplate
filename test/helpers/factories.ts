import { randomUUID } from 'node:crypto';
import type { TestAppContext } from './app.factory.js';
import { DEFAULT_PASSWORD, signUp } from './auth.js';
import { testEmail } from './http.js';
import type { User } from '../../src/modules/users/users.types.js';

export type TestRole = 'customer' | 'staff' | 'admin';

export interface TestUser {
  user: User;
  cookie: string;
  password: string;
  email: string;
}

/** Creates a real account through the public sign-up flow (customer by default). */
export async function createUser(
  context: TestAppContext,
  options: {
    label?: string;
    email?: string;
    password?: string;
    roles?: TestRole[];
  } = {},
): Promise<TestUser> {
  const email = options.email ?? testEmail(options.label ?? 'user');
  const password = options.password ?? DEFAULT_PASSWORD;
  const signed = await signUp(context, email, password);

  if (
    options.roles &&
    !(options.roles.length === 1 && options.roles[0] === 'customer')
  ) {
    await context.dataSource.query(
      `UPDATE "users" SET "roles" = $2, "updated_at" = now() WHERE "id" = $1`,
      [signed.user.id, options.roles],
    );
    signed.user = { ...signed.user, roles: [...options.roles] };
  }

  return { ...signed, email };
}

export const createCustomer = (context: TestAppContext, label = 'customer') =>
  createUser(context, { label, roles: ['customer'] });

export const createStaff = (context: TestAppContext, label = 'staff') =>
  createUser(context, { label, roles: ['staff'] });

export const createAdmin = (context: TestAppContext, label = 'admin') =>
  createUser(context, { label, roles: ['admin'] });

/** Inserts an API key row directly (the secret token is not stored). */
export async function createApiKeyRow(
  context: TestAppContext,
  options: {
    userId: string;
    id?: string;
    hash?: string;
    name?: string | null;
    scopes?: string[];
    createdAt?: Date;
    expiresAt?: Date;
    lastUsedAt?: Date | null;
    revokedAt?: Date | null;
  },
): Promise<{ id: string }> {
  const id = options.id ?? `ak_test_${randomUUID().replace(/-/g, '')}`;
  await context.dataSource.query(
    `INSERT INTO "api_keys"
      ("id", "user_id", "hash", "name", "scopes", "created_at", "expires_at", "last_used_at", "revoked_at")
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      id,
      options.userId,
      options.hash ?? `hash-${id}`,
      options.name ?? null,
      options.scopes ?? ['read', 'write'],
      options.createdAt ?? new Date(),
      options.expiresAt ?? new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      options.lastUsedAt ?? null,
      options.revokedAt ?? null,
    ],
  );
  return { id };
}

/** Inserts a security event row directly. */
export async function createSecurityEventRow(
  context: TestAppContext,
  options: {
    userId?: string | null;
    type: string;
    ip?: string | null;
    userAgent?: string | null;
    metadata?: Record<string, unknown> | null;
    createdAt?: Date;
  },
): Promise<void> {
  await context.dataSource.query(
    `INSERT INTO "security_events"
      ("user_id", "type", "ip", "user_agent", "metadata", "created_at")
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [
      options.userId ?? null,
      options.type,
      options.ip ?? null,
      options.userAgent ?? null,
      options.metadata ? JSON.stringify(options.metadata) : null,
      options.createdAt ?? new Date(),
    ],
  );
}
