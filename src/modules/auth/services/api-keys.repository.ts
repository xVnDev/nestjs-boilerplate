import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiKeyEntity } from '../entities/api-key.entity.js';

/** The API key to store: the id its bearer token names, and the hash. */
export interface NewApiKey {
  id: string;
  userId: string;
  hash: string;
  createdAt: Date;
  expiresAt: Date;
}

/**
 * The api_keys table. A key is looked up by its public id on every request
 * that carries it, and only its owner can revoke it.
 */
@Injectable()
export class ApiKeysRepository {
  constructor(
    @InjectRepository(ApiKeyEntity)
    private readonly apiKeys: Repository<ApiKeyEntity>,
  ) {}

  async create(key: NewApiKey): Promise<void> {
    await this.apiKeys.insert(key);
  }

  findById(id: string): Promise<ApiKeyEntity | null> {
    return this.apiKeys.findOneBy({ id });
  }

  /** The keys of one account, oldest first. */
  listByUser(userId: string): Promise<ApiKeyEntity[]> {
    return this.apiKeys.find({
      where: { userId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
  }

  /** Revokes a key, if it belongs to this account. */
  async revoke(id: string, userId: string): Promise<boolean> {
    const { affected } = await this.apiKeys.delete({ id, userId });

    return (affected ?? 0) > 0;
  }
}
