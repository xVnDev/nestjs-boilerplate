/**
 * @file Self-unlock use case.
 */

import { Injectable } from '@nestjs/common';
import type { LockoutStorePort } from '../../security/domain/ports/lockout-store.port.js';
import type { PasswordResetTokenPort } from '../../shared/ports/password-reset-token/password-reset-token.port.js';
import type { UserRepository } from '../../shared/ports/user-repository.port.js';
import { isRepo, isResetTokens } from './auth-use-case-guards.js';
import {
  clearUserLockout,
  isLockoutStore,
} from '../../security/application/lockout-state.js';

@Injectable()
export class SelfUnlockUseCase {
  private resetTokens?: PasswordResetTokenPort;
  private lockoutStore?: LockoutStorePort;
  private users?: UserRepository;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isResetTokens(arg)) this.resetTokens = arg as PasswordResetTokenPort;
      else if (isRepo(arg)) this.users = arg as UserRepository;
      else if (isLockoutStore(arg)) this.lockoutStore = arg;
    }
  }

  public async execute(input: unknown): Promise<{
    kind: 'unlocked' | 'invalidOrExpiredToken';
    status: 'unlocked' | 'invalidOrExpiredToken';
    type: 'unlocked' | 'invalidOrExpiredToken';
  }> {
    const token = String(
      (input as any)?.token ?? (input as any)?.dto?.token ?? '',
    );

    const userId = await this.resetTokens!.consume(token);
    if (!userId) {
      return {
        kind: 'invalidOrExpiredToken',
        status: 'invalidOrExpiredToken',
        type: 'invalidOrExpiredToken',
      };
    }

    const id = String(userId);
    if (this.lockoutStore) {
      await this.lockoutStore.reset(id);
    }
    if (this.users) {
      const user = await this.users.findById(id);
      if (user && typeof (user as any).clearLockout === 'function') {
        clearUserLockout(user);
        await this.users.save(user as any);
      }
    }

    return { kind: 'unlocked', status: 'unlocked', type: 'unlocked' };
  }
}
