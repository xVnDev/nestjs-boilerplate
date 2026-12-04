/**
 * @file Unit tests for {@link TypeOrmUserRepositoryAdapter}.
 */

import { describe, expect, it, vi, beforeAll } from 'vitest';
import { registerBlindIndexKey } from '../../../../common/crypto/blind-index.js';
import { EntityManager, Repository } from 'typeorm';
import { TypeOrmUserRepositoryAdapter } from './typeorm-user-repository.adapter.js';
import { User } from '../../domain/entities/user.entity.js';
import { Sub } from '../../domain/value-objects/sub.vo.js';
import { UserOrmEntity } from '../persistence/user.orm-entity.js';
import * as Uniqueness from '../../domain/services/user-uniqueness.service.js';

beforeAll(() => registerBlindIndexKey(Buffer.alloc(32, 7).toString('base64')));

describe('TypeOrmUserRepositoryAdapter', () => {
  it('returns null on findById miss', async () => {
    const repo = {
      findOne: vi.fn(async () => null),
      save: vi.fn(),
      softDelete: vi.fn(),
      find: vi.fn(),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    expect(await adapter.findById('missing')).toBeNull();
  });

  it('uses default paging when options are omitted', async () => {
    const repo = {
      findOne: vi.fn(),
      save: vi.fn(),
      softDelete: vi.fn(),
      find: vi.fn(async () => []),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    await adapter.findAll();
    expect(repo.find).toHaveBeenCalledWith({ skip: 0, take: 20 });
  });

  it('maps row to aggregate on findById', async () => {
    const repo = {
      findOne: vi.fn(async () => ({
        id: 'u1',
        sub: 'local:abc',
        email: 'a@b.com',
        passwordHash: 'h',
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        deletedAt: null,
      })),
      save: vi.fn(),
      softDelete: vi.fn(),
      find: vi.fn(),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    const user = await adapter.findById('u1');
    expect(user).not.toBeNull();
    expect(user?.email).toBe('a@b.com');
    expect(user?.sub.toString()).toBe('local:abc');
  });

  it('save consults uniqueness service', async () => {
    const spy = vi
      .spyOn(Uniqueness.UserUniquenessService, 'assertUnique')
      .mockImplementation(() => undefined);
    const repo = {
      findOne: vi.fn(),
      save: vi.fn(async (row: any) => row),
      softDelete: vi.fn(),
      find: vi.fn(),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    const fakerUser = new User({
      id: 'u2',
      sub: Sub.fromLocal('abc'),
      email: 'x@y.com',
      passwordHash: 'h',
    });
    const saved = await adapter.save(fakerUser);
    expect(spy).toHaveBeenCalled();
    expect(saved.id).toBe('u2');
    spy.mockRestore();
  });

  it('softDelete does not call delete', async () => {
    const repo = {
      findOne: vi.fn(),
      save: vi.fn(),
      softDelete: vi.fn(async () => undefined),
      delete: vi.fn(),
      find: vi.fn(),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    await adapter.softDelete('u1');
    expect(repo.softDelete).toHaveBeenCalledWith('u1');
    expect(repo.delete).not.toHaveBeenCalled();
  });

  it('findAll supports paging', async () => {
    const repo = {
      findOne: vi.fn(),
      save: vi.fn(),
      softDelete: vi.fn(),
      find: vi.fn(async () => []),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    await adapter.findAll({ page: 2, pageSize: 5 });
    expect(repo.find).toHaveBeenCalledWith({ skip: 5, take: 5 });
  });

  it('findBySub and findByEmail', async () => {
    const repo = {
      findOne: vi.fn(async () => null),
      save: vi.fn(),
      softDelete: vi.fn(),
      find: vi.fn(),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    expect(await adapter.findBySub(Sub.fromLocal('abc'))).toBeNull();
    expect(await adapter.findByEmail('a@b.com')).toBeNull();
    expect(repo.findOne).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ emailBlindIndex: expect.any(String) }),
      }),
    );
  });

  it('supports EntityManager constructor', async () => {
    const row = {
      emailBlindIndex: 'x',
      id: 'u1',
      sub: 'local:abc',
      email: 'a@b.com',
      passwordHash: 'h',
      isActive: true,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
    };
    const repo = {
      findOne: vi.fn(async () => row),
      save: vi.fn(async (r: any) => r),
      softDelete: vi.fn(),
      find: vi.fn(async () => []),
      getRepository: vi.fn(),
    } as unknown as Repository<any>;
    const em = {
      getRepository: vi.fn(() => repo),
    } as unknown as EntityManager;
    const adapter = new TypeOrmUserRepositoryAdapter(em, UserOrmEntity);
    const user = await adapter.findById('u1');
    expect(em.getRepository).toHaveBeenCalledWith(UserOrmEntity);
    expect(user?.id).toBe('u1');
  });

  it('filters deleted and same-id rows before uniqueness check on save', async () => {
    const spy = vi
      .spyOn(Uniqueness.UserUniquenessService, 'assertUnique')
      .mockImplementation(() => undefined);
    const kept = {
      id: 'other',
      sub: 'local:x',
      email: 'x@y.com',
      passwordHash: 'h',
      isActive: true,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
    };
    const deleted = {
      ...kept,
      id: 'deleted',
      sub: 'local:deleted',
      email: 'deleted@y.com',
      deletedAt: new Date('2026-01-02T00:00:00.000Z'),
    };
    const sameId = {
      ...kept,
      id: 'u2',
      sub: 'local:same',
      email: 'same@y.com',
    };
    const repo = {
      findOne: vi.fn(),
      save: vi.fn(async (row: any) => row),
      softDelete: vi.fn(),
      find: vi.fn(async () => [kept, deleted, sameId]),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    const user = new User({
      id: 'u2',
      sub: Sub.fromLocal('abc'),
      email: 'u2@y.com',
      passwordHash: 'h',
    });
    const saved = await adapter.save(user);
    expect(spy).toHaveBeenCalled();
    expect(spy.mock.calls[0][0]).toHaveLength(2);
    expect(saved.id).toBe('u2');
    spy.mockRestore();
  });

  it('maps rows on findBySub, findByEmail and findAll', async () => {
    const row = {
      emailBlindIndex: 'x',
      id: 'u1',
      sub: 'local:abc',
      email: 'a@b.com',
      passwordHash: 'h',
      isActive: true,
      emailVerified: true,
      failedLoginAttempts: 2,
      lockoutLevel: 'temporary' as const,
      lockedUntil: new Date('2026-01-01T00:10:00.000Z'),
      temporaryLockCount: 1,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
    };
    const repo = {
      findOne: vi.fn(async () => row),
      save: vi.fn(),
      softDelete: vi.fn(),
      find: vi.fn(async () => [row]),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    const bySub = await adapter.findBySub(Sub.fromLocal('abc'));
    const byEmail = await adapter.findByEmail('A@B.com');
    const all = await adapter.findAll({ page: 1, pageSize: 2 });
    expect(bySub?.email).toBe('a@b.com');
    expect(byEmail?.sub.toString()).toBe('local:abc');
    expect(all).toHaveLength(1);
    expect(repo.find).toHaveBeenCalledWith({ skip: 0, take: 2 });
  });

  it('links external identity when row exists', async () => {
    const row = {
      emailBlindIndex: 'x',
      id: 'u1',
      sub: 'local:abc',
      email: 'a@b.com',
      passwordHash: 'h',
      isActive: true,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      deletedAt: null,
    };
    const repo = {
      findOne: vi.fn(async () => row),
      save: vi.fn(async (r: any) => ({ ...r, sub: 'google:1' })),
      softDelete: vi.fn(),
      find: vi.fn(),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    const user = await adapter.linkExternalIdentity(
      'u1',
      new Sub('google:1'),
      'google',
    );
    expect(user?.sub.toString()).toBe('google:1');
  });

  it('returns null when linkExternalIdentity row is missing', async () => {
    const repo = {
      findOne: vi.fn(async () => null),
      save: vi.fn(),
      softDelete: vi.fn(),
      find: vi.fn(),
    } as unknown as Repository<any>;
    const adapter = new TypeOrmUserRepositoryAdapter(repo);
    await expect(
      adapter.linkExternalIdentity('missing', new Sub('google:1'), 'google'),
    ).resolves.toBeNull();
  });
});
