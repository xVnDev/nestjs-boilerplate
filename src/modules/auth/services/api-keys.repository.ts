import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import type { ApiKeyScope } from '../api-key.types.js';
import { defaultApiKeyScopes } from '../api-key.types.js';
import { ApiKeyEntity } from '../entities/api-key.entity.js';

/** How often a busy key writes `last_used_at`, at most. */
export const API_KEY_LAST_USED_TOUCH_INTERVAL_MS = 60_000;

/** The API key to store: the id its bearer token names, and the hash. */
export interface NewApiKey {
  id: string;
  userId: string;
  hash: string;
  name?: string | null;
  scopes?: readonly ApiKeyScope[];
  createdAt: Date;
  expiresAt: Date;
}

/**
 * The api_keys table. A key is looked up by its public id on every request
 * that carries it, and only its owner can revoke it. Revoking is a soft
 * delete: the row stays, with the moment it stopped working.
 */
@Injectable()
export class ApiKeysRepository {
  constructor(
    @InjectRepository(ApiKeyEntity)
    private readonly apiKeys: Repository<ApiKeyEntity>,
  ) {}

  async create(key: NewApiKey): Promise<void> {
    await this.apiKeys.insert({
      ...key,
      name: key.name ?? null,
      scopes: [...(key.scopes ?? defaultApiKeyScopes)],
    });
  }

  findById(id: string): Promise<ApiKeyEntity | null> {
    return this.apiKeys.findOneBy({ id });
  }

  /** The keys of one account, oldest first, revoked ones included. */
  listByUser(userId: string): Promise<ApiKeyEntity[]> {
    return this.apiKeys.find({
      where: { userId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  /**
   * Revokes a key, if it belongs to this account and is not revoked yet.
   * A second revoke answers `false`, so the route can tell the two apart.
   */
  async revoke(id: string, userId: string, at = new Date()): Promise<boolean> {
    const { affected } = await this.apiKeys.update(
      { id, userId, revokedAt: IsNull() },
      { revokedAt: at },
    );

    return (affected ?? 0) > 0;
  }

  /**
   * Revokes every key of an account that is still live, as deleting the
   * account does. Answers how many stopped working.
   */
  async revokeAllForUser(userId: string, at = new Date()): Promise<number> {
    const { affected } = await this.apiKeys.update(
      { userId, revokedAt: IsNull() },
      { revokedAt: at },
    );

    return affected ?? 0;
  }

  /**
   * Records that a key authenticated. A key in constant use writes at most
   * once per {@link API_KEY_LAST_USED_TOUCH_INTERVAL_MS}, so a script that
   * polls does not turn every request into an `UPDATE`.
   */
  async touchLastUsed(id: string, at = new Date()): Promise<void> {
    const staleBefore = new Date(
      at.getTime() - API_KEY_LAST_USED_TOUCH_INTERVAL_MS,
    );

    await this.apiKeys
      .createQueryBuilder()
      .update()
      .set({ lastUsedAt: at })
      .where('id = :id', { id })
      .andWhere('(last_used_at IS NULL OR last_used_at < :staleBefore)', {
        staleBefore,
      })
      .execute();
  }
}
