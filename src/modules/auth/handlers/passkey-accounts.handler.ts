import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  PasskeyHandler,
  type PasskeyAccount,
} from '@nestjs/authentication';
import { UsersRepository } from '../../users/users.repository.js';

/**
 * Resolves the account a passkey proved before `PasskeyService` signs it in,
 * so a closed or deleted account cannot sign in with one. A refused lookup
 * is a `passkey-refused` event with `refused` as its reason.
 */
@Injectable()
export class PasskeyAccounts extends PasskeyHandler {
  constructor(
    private readonly users: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerHandler('passkey', this);
  }

  // Return null to refuse: an account that was closed since the passkey was added.
  async resolveUser(userId: string): Promise<PasskeyAccount | null> {
    return (await this.users.findById(userId)) ?? null;
  }
}
