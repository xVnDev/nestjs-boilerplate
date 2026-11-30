/**
 * @file Lockout guard service.
 */

import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { LockoutStorePort } from '../../domain/ports/lockout-store.port.js';

function isStore(value: unknown): value is LockoutStorePort {
  return (
    !!value &&
    typeof (value as { recordFailure?: unknown }).recordFailure ===
      'function' &&
    typeof (value as { isLocked?: unknown }).isLocked === 'function' &&
    typeof (value as { reset?: unknown }).reset === 'function'
  );
}

@Injectable()
export class LockoutGuardService {
  private store?: LockoutStorePort;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isStore(arg)) this.store = arg as LockoutStorePort;
    }
  }

  private getStore(): LockoutStorePort | undefined {
    return this.store;
  }

  public async isLocked(identifier: string): Promise<boolean> {
    const store = this.getStore();
    if (!store) return false;
    return store.isLocked(identifier);
  }

  public async recordFailure(identifier: string): Promise<number> {
    const store = this.getStore();
    if (!store) return 0;
    return store.recordFailure(identifier);
  }

  public async reset(identifier: string): Promise<void> {
    const store = this.getStore();
    if (!store) return;
    await store.reset(identifier);
  }

  public async assertNotLocked(identifier: string): Promise<void> {
    if (await this.isLocked(identifier)) {
      throw new UnauthorizedException('account temporarily locked');
    }
  }
}
