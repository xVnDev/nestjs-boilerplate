/**
 * @file Self-unlock use case.
 */

import { Injectable } from '@nestjs/common';
import type { LockoutStorePort } from '../../security/domain/ports/lockout-store.port.js';
import type { PasswordResetTokenPort } from '../../shared/ports/password-reset-token/password-reset-token.port.js';

function isResetTokens(v: unknown): v is PasswordResetTokenPort {
  return (
    !!v &&
    typeof (v as { consume?: unknown }).consume === 'function' &&
    typeof (v as { issue?: unknown }).issue === 'function'
  );
}
function isStore(v: unknown): v is LockoutStorePort {
  return (
    !!v &&
    typeof (v as { reset?: unknown }).reset === 'function' &&
    typeof (v as { isLocked?: unknown }).isLocked === 'function'
  );
}

@Injectable()
export class SelfUnlockUseCase {
  private resetTokens?: PasswordResetTokenPort;
  private lockoutStore?: LockoutStorePort;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isResetTokens(arg)) this.resetTokens = arg as PasswordResetTokenPort;
      else if (isStore(arg)) this.lockoutStore = arg as LockoutStorePort;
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

    if (this.lockoutStore) {
      await this.lockoutStore.reset(String(userId));
    }

    return { kind: 'unlocked', status: 'unlocked', type: 'unlocked' };
  }
}
