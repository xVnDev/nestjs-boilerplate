import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  SessionCookieProvider,
  type SessionRecord,
} from '@nestjs/authentication';
import type { User } from '../../users/users.types.js';
import { UsersRepository } from '../../users/users.repository.js';

/**
 * Authenticates the browser's session cookie: the first provider the guard
 * runs. A deleted user ends the session instead of authenticating it.
 *
 * Registered at order 0, before the bearer-token provider, so a browser that
 * sends both credentials is treated as a browser.
 */
@Injectable()
export class SessionAuth extends SessionCookieProvider<User> {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    // Adds this provider to the chain the guard runs for every request.
    registry.registerProvider(this, { order: 0 });
  }

  // Called for every request with a live session cookie.
  // Returning null (the user was deleted) ends the session.
  protected validate(session: SessionRecord): Promise<User | undefined> {
    return this.users.findById(session.userId);
  }
}
