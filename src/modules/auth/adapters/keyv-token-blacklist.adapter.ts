/**
 * @file Keyv Redis token blacklist adapter.
 */

import type { TokenBlacklist } from '../../shared/ports/token-blacklist.port.js';
import {
  resolveKeyvArgs,
  type KeyvLike as KeyvLikeType,
} from '../../../common/keyv/keyv-adapter.utils.js';

type KeyvLike = KeyvLikeType;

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
    const resolved = resolveKeyvArgs(
      [keyvOrOptions, namespace],
      ['namespace', 'redisUrl'],
    );
    this.keyv = resolved.keyv;
    this.namespace = resolved.namespace ?? namespace ?? 'nestjs-ddd:blacklist';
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
