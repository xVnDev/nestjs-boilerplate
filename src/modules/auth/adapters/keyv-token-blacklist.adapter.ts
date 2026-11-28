/**
 * @file Keyv Redis token blacklist adapter.
 */

import Keyv from 'keyv';
import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';

type KeyvLike = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown, ttl?: number): Promise<unknown>;
  delete(key: string): Promise<boolean>;
  has?(key: string): Promise<boolean>;
};

export class KeyvTokenBlacklistAdapter implements TokenBlacklist {
  private readonly keyv: KeyvLike;
  private readonly namespace: string;

  public constructor(
    keyvOrOptions:
      | KeyvLike
      | {
          keyv?: KeyvLike;
          namespace?: string;
          redisUrl?: string;
        } = {} as never,
    namespace?: string,
  ) {
    if (
      keyvOrOptions &&
      typeof keyvOrOptions === 'object' &&
      ('get' in keyvOrOptions || 'set' in keyvOrOptions)
    ) {
      this.keyv = keyvOrOptions as KeyvLike;
      this.namespace = namespace ?? 'nestjs-ddd:blacklist';
    } else {
      const opts = (keyvOrOptions ?? {}) as {
        keyv?: KeyvLike;
        namespace?: string;
        redisUrl?: string;
      };
      if (opts.keyv) {
        this.keyv = opts.keyv;
      } else if (opts.redisUrl) {
        this.keyv = new Keyv() as unknown as KeyvLike;
      } else {
        this.keyv = new Keyv() as unknown as KeyvLike;
      }
      this.namespace = opts.namespace ?? namespace ?? 'nestjs-ddd:blacklist';
    }
  }

  private prefix(jti: string): string {
    return `${this.namespace}:${jti}`;
  }

  public async add(jti: string, expiresAt: Date): Promise<void> {
    const ttl = Math.max(0, expiresAt.getTime() - Date.now());
    await this.keyv.set(this.prefix(jti), true, ttl);
  }

  public async has(jti: string): Promise<boolean> {
    if (typeof this.keyv.has === 'function') {
      return Boolean(await this.keyv.has(this.prefix(jti)));
    }
    const value = await this.keyv.get(this.prefix(jti));
    return value !== undefined && value !== null;
  }

  public async delete(jti: string): Promise<void> {
    await this.keyv.delete(this.prefix(jti));
  }
}
