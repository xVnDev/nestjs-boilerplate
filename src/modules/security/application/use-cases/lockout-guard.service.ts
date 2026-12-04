/**
 * @file Lockout guard service.
 */

import { Injectable, UnauthorizedException } from '@nestjs/common';
import type { LockoutStorePort } from '../../domain/ports/lockout-store.port.js';
import {
  hashAuditIdentifier,
  isAuditEmitter,
  type AuditEmitterLike,
} from '../audit.emitter.js';
import { isLockoutStore } from '../lockout-state.js';

@Injectable()
export class LockoutGuardService {
  private store?: LockoutStorePort;
  private audit?: AuditEmitterLike;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isLockoutStore(arg)) this.store = arg;
      else if (isAuditEmitter(arg)) this.audit = arg;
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
    const attempts = await store.recordFailure(identifier);
    await this.audit?.emit({
      actorId: hashAuditIdentifier(identifier),
      action: 'security.lockout',
      target: hashAuditIdentifier(identifier),
      outcome: 'failure',
      metadata: { attempts },
    });
    return attempts;
  }

  public async reset(identifier: string): Promise<void> {
    const store = this.getStore();
    if (!store) return;
    await store.reset(identifier);
    await this.audit?.emit({
      actorId: hashAuditIdentifier(identifier),
      action: 'security.lockout.reset',
      target: hashAuditIdentifier(identifier),
      outcome: 'success',
      metadata: {},
    });
  }

  public async assertNotLocked(identifier: string): Promise<void> {
    if (await this.isLocked(identifier)) {
      await this.audit?.emit({
        actorId: hashAuditIdentifier(identifier),
        action: 'security.lockout',
        target: hashAuditIdentifier(identifier),
        outcome: 'denied',
        metadata: { reason: 'locked' },
      });
      throw new UnauthorizedException();
    }
  }
}
