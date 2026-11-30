/**
 * @file Unit tests for {@link CreateUserUseCase}.
 */

import { describe, expect, it, vi } from 'vitest';
import { CreateUserUseCase } from './create-user.use-case.js';
import { User } from '../../domain/entities/user.entity.js';
import { UserUniquenessService } from '../../domain/services/user-uniqueness.service.js';

describe('CreateUserUseCase', () => {
  it('hashes, checks uniqueness and saves', async () => {
    const hash = vi.fn(async () => 'hashed');
    const save = vi.fn(async (u: User) => u);
    const hasher = { hash, verify: vi.fn(), needsRehash: vi.fn() };
    const repo = {
      save,
      findById: vi.fn(),
      findBySub: vi.fn(),
      findByEmail: vi.fn(),
      findAll: vi.fn(),
      softDelete: vi.fn(),
    };
    const useCase = new CreateUserUseCase(hasher as any, repo as any);
    const dto = {
      email: 'a@b.com',
      password: 'password123',
      isActive: true,
    } as any;
    const result = await useCase.execute(dto);
    expect(hash).toHaveBeenCalledWith('password123');
    expect(save).toHaveBeenCalled();
    expect(result).toBeDefined();
  });

  it('uses provided sub when supplied', async () => {
    const hash = vi.fn(async () => 'hashed');
    const save = vi.fn(async (u: User) => u);
    const hasher = { hash, verify: vi.fn(), needsRehash: vi.fn() };
    const repo = {
      save,
      findById: vi.fn(),
      findBySub: vi.fn(),
      findByEmail: vi.fn(),
      findAll: vi.fn(),
      softDelete: vi.fn(),
    };
    const useCase = new CreateUserUseCase(hasher as any, repo as any);
    const dto = {
      email: 'a@b.com',
      password: 'password123',
      sub: 'local:provided',
      isActive: false,
    } as any;
    const result = await useCase.execute(dto);
    expect(hash).toHaveBeenCalledWith('password123');
    expect(save).toHaveBeenCalled();
    expect(result).toBeDefined();
  });

  it('propagates duplicate error without saving', async () => {
    const hash = vi.fn(async () => 'hashed');
    const save = vi.fn();
    const hasher = { hash, verify: vi.fn(), needsRehash: vi.fn() };
    const repo = {
      save,
      findById: vi.fn(),
      findBySub: vi.fn(),
      findByEmail: vi.fn(),
      findAll: vi.fn(),
      softDelete: vi.fn(),
    };
    const spy = vi
      .spyOn(UserUniquenessService, 'assertUnique')
      .mockImplementation(() => {
        throw new Error('duplicate');
      });
    const useCase = new CreateUserUseCase(hasher as any, repo as any);
    const dto = { email: 'a@b.com', password: 'password123' } as any;
    await expect(useCase.execute(dto)).rejects.toThrow('duplicate');
    expect(save).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});
describe('CreateUserUseCase policy', () => {
  function makeMocks(policy?: any) {
    const hash = vi.fn(async () => 'hashed');
    const save = vi.fn(async (u: any) => u);
    const hasher = { hash, verify: vi.fn(), needsRehash: vi.fn() };
    const repo = {
      save,
      findById: vi.fn(),
      findBySub: vi.fn(),
      findByEmail: vi.fn(),
      findAll: vi.fn(),
      softDelete: vi.fn(),
    };
    const useCase = new CreateUserUseCase(hasher as any, repo as any, policy);
    return { hash, save, useCase };
  }

  it('uses enforce branch', async () => {
    const enforce = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ enforce });
    await useCase.execute({ email: 'a@b.com', password: 'password123' } as any);
    expect(enforce).toHaveBeenCalledWith('password123');
  });

  it('uses validate branch', async () => {
    const validate = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ validate });
    await useCase.execute({ email: 'a@b.com', password: 'password123' } as any);
    expect(validate).toHaveBeenCalledWith('password123');
  });

  it('uses execute branch', async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ execute });
    await useCase.execute({ email: 'a@b.com', password: 'password123' } as any);
    expect(execute).toHaveBeenCalledWith('password123');
  });

  it('uses check branch success', async () => {
    const check = vi.fn().mockResolvedValue({ ok: true, reasons: [] });
    const { useCase } = makeMocks({ check });
    await useCase.execute({ email: 'a@b.com', password: 'password123' } as any);
    expect(check).toHaveBeenCalledWith('password123');
  });

  it('throws on check branch failure', async () => {
    const check = vi
      .fn()
      .mockResolvedValue({ ok: false, reasons: ['too-short'] });
    const { useCase } = makeMocks({ check });
    await expect(
      useCase.execute({ email: 'a@b.com', password: 'password123' } as any),
    ).rejects.toThrow('Password policy violation');
  });
});
