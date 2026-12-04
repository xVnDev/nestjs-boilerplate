/**
 * @file TypeORM user repository adapter.
 */

import { Injectable } from '@nestjs/common';
import type { EntityTarget } from 'typeorm';
import { EntityManager, Repository } from 'typeorm';
import type { UserRepository } from '../../../shared/ports/user-repository.port.js';
import { User } from '../../domain/entities/user.entity.js';
import { Sub } from '../../domain/value-objects/sub.vo.js';
import { UserUniquenessService } from '../../domain/services/user-uniqueness.service.js';
import { UserOrmEntity } from '../persistence/user.orm-entity.js';
import { blindIndex } from '../../../../common/crypto/blind-index.js';

@Injectable()
export class TypeOrmUserRepositoryAdapter implements UserRepository {
  private readonly entityManager?: EntityManager;
  private readonly entityTarget?: EntityTarget<UserOrmEntity>;
  private readonly repository?: Repository<UserOrmEntity>;

  constructor(
    source: Repository<UserOrmEntity> | EntityManager,
    entityTarget?: EntityTarget<UserOrmEntity>,
  ) {
    if (entityTarget !== undefined) {
      this.entityManager = source as EntityManager;
      this.entityTarget = entityTarget;
    } else {
      this.repository = source as Repository<UserOrmEntity>;
    }
  }

  private getRepository(): Repository<UserOrmEntity> {
    if (this.repository) return this.repository;
    /* v8 ignore next 3 */
    return (this.entityManager as EntityManager).getRepository(
      this.entityTarget as EntityTarget<UserOrmEntity>,
    );
  }

  private toOrm(user: User): UserOrmEntity {
    const row = new UserOrmEntity();
    row.id = user.id;
    row.sub = user.sub.value;
    row.email = user.email;
    row.emailBlindIndex = blindIndex(user.email.trim().toLowerCase(), {
      context: 'user.email',
    });
    row.passwordHash = user.passwordHash;
    row.isActive = user.isActive;
    row.emailVerified = user.emailVerified;
    row.failedLoginAttempts = user.failedLoginAttempts ?? 0;
    row.lockoutLevel = user.lockoutLevel ?? null;
    row.lockedUntil = user.lockedUntil ?? null;
    row.temporaryLockCount = user.temporaryLockCount ?? 0;
    row.createdAt = user.createdAt;
    row.updatedAt = user.updatedAt;
    row.deletedAt = null;
    return row;
  }

  private toDomain(row: UserOrmEntity): User {
    return new User({
      id: row.id,
      sub: new Sub(row.sub),
      email: row.email,
      passwordHash: row.passwordHash,
      isActive: row.isActive,
      emailVerified: row.emailVerified,
      failedLoginAttempts: row.failedLoginAttempts,
      lockoutLevel: row.lockoutLevel,
      lockedUntil: row.lockedUntil,
      temporaryLockCount: row.temporaryLockCount,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    });
  }

  async save(user: User): Promise<User> {
    const rows = await this.getRepository().find();
    const existing = (rows ?? [])
      .filter((r: any) => r.id !== user.id && r.deletedAt == null)
      .map((r: any) => this.toDomain(r));
    UserUniquenessService.assertUnique([...existing, user]);
    const row = this.toOrm(user);
    const saved = await this.getRepository().save(row);
    return this.toDomain(saved);
  }

  async findById(id: string): Promise<User | null> {
    const row = await this.getRepository().findOne({ where: { id } });
    return row ? this.toDomain(row) : null;
  }

  async findBySub(sub: Sub): Promise<User | null> {
    const row = await this.getRepository().findOne({
      where: { sub: sub.toString() },
    });
    return row ? this.toDomain(row) : null;
  }

  async findByEmail(email: string): Promise<User | null> {
    const normalized = email.trim().toLowerCase();
    const row = await this.getRepository().findOne({
      where: {
        emailBlindIndex: blindIndex(normalized, { context: 'user.email' }),
      },
    });
    return row ? this.toDomain(row) : null;
  }

  async linkExternalIdentity(
    userId: string,
    sub: Sub,
    _provider: string,
  ): Promise<User | null> {
    const repo = this.getRepository();
    const row = await repo.findOne({ where: { id: userId } });
    if (!row) return null;
    row.sub = sub.toString();
    const saved = await repo.save(row);
    return this.toDomain(saved);
  }

  async findAll(options?: {
    page?: number;
    pageSize?: number;
  }): Promise<User[]> {
    const page = options?.page ?? 1;
    const pageSize = options?.pageSize ?? 20;
    const rows = await this.getRepository().find({
      skip: (page - 1) * pageSize,
      take: pageSize,
    });
    return rows.map((row) => this.toDomain(row));
  }

  async softDelete(id: string): Promise<void> {
    await this.getRepository().softDelete(id);
  }
}
