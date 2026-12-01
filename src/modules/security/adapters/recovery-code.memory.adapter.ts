/**
 * @file In-memory single-use recovery code adapter.
 */

import { randomBytes } from 'node:crypto';
import type { RecoveryCodePort } from '../domain/ports/recovery-code.port.js';
import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';

function isHasher(v: unknown): v is PasswordHasher {
  return (
    !!v &&
    typeof (v as { hash?: unknown }).hash === 'function' &&
    typeof (v as { verify?: unknown }).verify === 'function'
  );
}

export class RecoveryCodeMemoryAdapter implements RecoveryCodePort {
  private readonly hasher: PasswordHasher;
  private readonly store = new Map<string, string[]>();

  public constructor(...args: unknown[]) {
    let hasher: PasswordHasher | undefined;
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isHasher(arg)) hasher = arg as PasswordHasher;
    }
    this.hasher =
      hasher ??
      ({
        hash: async (plain: string) => `hashed:${plain}`,
        verify: async (plain: string, digest: string) =>
          digest === `hashed:${plain}`,
        needsRehash: () => false,
      } as PasswordHasher);
  }

  public async issue(userId: string, count: number = 10): Promise<string[]> {
    const codes: string[] = [];
    const hashes: string[] = [];
    for (let i = 0; i < count; i++) {
      const code = randomBytes(4).toString('hex');
      codes.push(code);
      hashes.push(await this.hasher.hash(code));
    }
    const existing = this.store.get(userId) ?? [];
    this.store.set(userId, [...existing, ...hashes]);
    return codes;
  }

  public async verify(code: string, userId: string): Promise<boolean> {
    const hashes = this.store.get(userId) ?? [];
    for (const h of hashes) {
      if (await this.hasher.verify(code, h)) return true;
    }
    return false;
  }

  public async consume(code: string, userId: string): Promise<boolean> {
    const hashes = this.store.get(userId) ?? [];
    for (let i = 0; i < hashes.length; i++) {
      if (await this.hasher.verify(code, hashes[i])) {
        hashes.splice(i, 1);
        this.store.set(userId, hashes);
        return true;
      }
    }
    return false;
  }

  public async invalidate(userId: string): Promise<void> {
    this.store.delete(userId);
  }
}

export const MemoryRecoveryCodeAdapter = RecoveryCodeMemoryAdapter;
