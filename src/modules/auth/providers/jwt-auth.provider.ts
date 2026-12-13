import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { UsersRepository } from '../../users/users.repository.js';

/**
 * Authenticates `Authorization: Bearer <jwt>` for mobile and API clients: the
 * second provider the guard runs. The access token only names the user; the
 * row is read again, so a deleted account cannot keep using a live token.
 *
 * Registered at order 1. It verifies the tokens the module's `accessToken`
 * option signs, with the same key, issuer and audience.
 */
@Injectable()
export class JwtAuth extends JwtBearerProvider<User> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    // The key, issuer and audience come from the `accessToken` options. The
    // realm is the same one `ApiKeyAuth` uses, so a request without
    // credentials gets a single `Bearer realm="store"` challenge.
    super({ realm: 'store' });
    // Second in the chain, after SessionAuth (order 0).
    registry.registerProvider(this, { order: 1 });
  }

  // Called after the signature and claims checked out.
  // Returning null (the user was deleted) rejects the token.
  protected validate(claims: JwtClaims): Promise<User | undefined> {
    return claims.sub
      ? this.users.findById(claims.sub)
      : Promise.resolve(undefined);
  }
}
