import { Injectable } from '@nestjs/common';
import {
  ApiKeyProvider,
  AuthenticationRegistry,
  type ApiKeyRecord,
} from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { UsersRepository } from '../../users/users.repository.js';
import { ApiKeysRepository } from '../services/api-keys.repository.js';

/**
 * Authenticates `Authorization: Bearer cat_<id>_<secret>` for scripts and
 * partner systems: the third provider the guard runs. It reads the key's row
 * and its owner, and leaves the hash and expiry checks to the package.
 *
 * Registered at order 2. A key never counts as a second factor, so a route
 * that requires MFA refuses it.
 */
@Injectable()
export class ApiKeyAuth extends ApiKeyProvider<User> {
  constructor(
    private readonly apiKeys: ApiKeysRepository,
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    // Keys look like cat_<id>_<secret>; the prefix tells secret scanners what
    // they found, and `store` is the realm shared with the bearer tokens.
    super({ prefix: 'cat', realm: 'store' });
    // Third in the chain, after SessionAuth (order 0) and JwtAuth (order 1).
    registry.registerProvider(this, { order: 2 });
  }

  // Called with the id part of a key. Returning null (no such key, or its
  // owner was deleted) rejects the key.
  protected async findKey(id: string): Promise<ApiKeyRecord<User> | null> {
    const key = await this.apiKeys.findById(id);
    const user = key && (await this.users.findById(key.userId));

    return user ? { hash: key.hash, user, expiresAt: key.expiresAt } : null;
  }
}
