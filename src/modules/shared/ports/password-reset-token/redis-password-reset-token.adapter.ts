/**
 * @file Redis password reset token adapter (Keyv-backed).
 */

import { randomBytes } from 'node:crypto';
import type { PasswordResetTokenPort } from './password-reset-token.port.js';
import {
  resolveKeyvArgs,
  type KeyvLike as KeyvLikeType,
} from '../../../../common/keyv/keyv-adapter.utils.js';

type KeyvLike = KeyvLikeType;

interface RedisPasswordResetTokenOptions {
  keyv?: KeyvLike;
  namespace?: string;
  redisUrl?: string;
}

export class RedisPasswordResetTokenAdapter implements PasswordResetTokenPort {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;

  public constructor(
    keyvOrOptions: KeyvLike | RedisPasswordResetTokenOptions = {} as never,
    namespace?: string,
  ) {
    const resolved = resolveKeyvArgs(
      [keyvOrOptions, namespace],
      ['namespace', 'redisUrl'],
    );
    this.keyv = resolved.keyv;
    this.namespace =
      resolved.namespace ?? namespace ?? 'nestjs-ddd:password-reset';
  }

  private prefix(token: string): string {
    return `${this.namespace}:${token}`;
  }

  public async issue(userId: string, ttl: number): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const ttlMs = Math.max(0, (Number.isFinite(ttl) ? ttl : 0) * 1000);
    await this.keyv.set(this.prefix(token), userId, ttlMs);
    return token;
  }

  public async consume(token: string): Promise<string | null> {
    const key = this.prefix(token);
    let value: unknown;
    if (typeof this.keyv.has === 'function' && !(await this.keyv.has(key))) {
      // fall through to get for compatibility
    }
    value = await this.keyv.get(key);
    if (value === undefined || value === null) return null;
    await this.keyv.delete(key);
    return String(value);
  }
}

// Backwards-compatible alias.
export const KeyvPasswordResetTokenAdapter = RedisPasswordResetTokenAdapter;
