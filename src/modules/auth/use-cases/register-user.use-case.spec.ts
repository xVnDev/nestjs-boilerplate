/**
 * @file Unit tests for the registration use case.
 */

import { describe, expect, it, vi } from 'vitest';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { RegisterUserUseCase } from './register-user.use-case.js';

describe('RegisterUserUseCase', () => {
  it('returns duplicateEmail and writes nothing when email exists', async () => {
    const faker = createSeededFaker(1);
    const email = faker.internet.email().toLowerCase();
    const users = {
      findByEmail: vi.fn().mockResolvedValue({ id: 'existing' }),
      save: vi.fn(),
    } as any;
    const hasher = { hash: vi.fn() } as any;
    const idGen = { next: vi.fn() } as any;

    const useCase = new RegisterUserUseCase(users, hasher, idGen);
    const result = await useCase.execute({ email, password: 'password123' });

    expect(
      (result as any).kind ?? (result as any).status ?? (result as any).type,
    ).toBe('duplicateEmail');
    expect(hasher.hash).not.toHaveBeenCalled();
    expect(users.save).not.toHaveBeenCalled();
  });

  it('hashes then creates one user on happy path', async () => {
    const faker = createSeededFaker(2);
    const email = faker.internet.email().toLowerCase();
    const users = {
      findByEmail: vi.fn().mockResolvedValue(null),
      save: vi.fn().mockImplementation(async (u: any) => u),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hash') } as any;
    const idGen = { next: vi.fn().mockReturnValue('generated-id') } as any;

    const useCase = new RegisterUserUseCase(users, hasher, idGen);
    const result = await useCase.execute({ email, password: 'password123' });

    expect(
      (result as any).kind ?? (result as any).status ?? (result as any).type,
    ).toBe('created');
    expect(hasher.hash).toHaveBeenCalledTimes(1);
    expect(users.save).toHaveBeenCalledTimes(1);
    const saved = users.save.mock.calls[0][0];
    expect(saved.email).toBe(email);
  });

  it('propagates repository errors', async () => {
    const users = {
      findByEmail: vi.fn().mockRejectedValue(new Error('boom')),
      save: vi.fn(),
    } as any;
    const hasher = { hash: vi.fn() } as any;
    const idGen = { next: vi.fn() } as any;

    const useCase = new RegisterUserUseCase(users, hasher, idGen);
    await expect(
      useCase.execute({ email: 'a@b.com', password: 'password123' }),
    ).rejects.toThrow('boom');
  });

  it('builds an instance via fromTokens', () => {
    const users = { findByEmail: vi.fn(), save: vi.fn() } as any;
    const hasher = { hash: vi.fn() } as any;
    const idGen = { next: vi.fn().mockReturnValue('generated-id') } as any;

    const useCase = RegisterUserUseCase.fromTokens(users, hasher, idGen);

    expect(useCase).toBeInstanceOf(RegisterUserUseCase);
  });

  it('accepts constructor args in any order and skips nullish ones', () => {
    const users = { findByEmail: vi.fn(), save: vi.fn() } as any;
    const hasher = { hash: vi.fn() } as any;
    const idGen = { next: vi.fn().mockReturnValue('generated-id') } as any;

    const useCase = new RegisterUserUseCase(
      null,
      users,
      undefined,
      hasher,
      idGen,
    );

    expect(useCase).toBeInstanceOf(RegisterUserUseCase);
  });

  it('reads email and password from a dto payload', async () => {
    const faker = createSeededFaker(3);
    const email = faker.internet.email().toLowerCase();
    const users = {
      findByEmail: vi.fn().mockResolvedValue(null),
      save: vi.fn().mockImplementation(async (u: any) => u),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hash') } as any;
    const idGen = { next: vi.fn().mockReturnValue('generated-id') } as any;

    const useCase = new RegisterUserUseCase(users, hasher, idGen);
    const result = await useCase.execute({
      dto: { email, password: 'password123' },
    });

    expect(
      (result as any).kind ?? (result as any).status ?? (result as any).type,
    ).toBe('created');
  });
});
describe('RegisterUserUseCase policy', () => {
  function makeMocks(policy?: any) {
    const users = {
      findByEmail: vi.fn().mockResolvedValue(null),
      save: vi.fn().mockImplementation(async (u: any) => u),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hash') } as any;
    const idGen = { next: vi.fn().mockReturnValue('generated-id') } as any;
    const useCase = policy
      ? new RegisterUserUseCase(users, hasher, idGen, policy)
      : new RegisterUserUseCase(users, hasher, idGen);
    return { users, hasher, useCase };
  }

  it('uses enforce branch', async () => {
    const enforce = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ enforce });
    await useCase.execute({ email: 'a@b.com', password: 'password123' });
    expect(enforce).toHaveBeenCalledWith('password123');
  });

  it('uses validate branch', async () => {
    const validate = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ validate, check: vi.fn() });
    await useCase.execute({ email: 'a@b.com', password: 'password123' });
    expect(validate).toHaveBeenCalledWith('password123');
  });

  it('uses execute branch', async () => {
    const execute = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ execute });
    await useCase.execute({ email: 'a@b.com', password: 'password123' });
    expect(execute).toHaveBeenCalledWith('password123');
  });

  it('uses check branch success', async () => {
    const check = vi.fn().mockResolvedValue({ ok: true, reasons: [] });
    const { useCase } = makeMocks({ check });
    await useCase.execute({ email: 'a@b.com', password: 'password123' });
    expect(check).toHaveBeenCalledWith('password123');
  });

  it('throws on check branch failure', async () => {
    const check = vi
      .fn()
      .mockResolvedValue({ ok: false, reasons: ['too-short'] });
    const { useCase } = makeMocks({ check });
    await expect(
      useCase.execute({ email: 'a@b.com', password: 'password123' }),
    ).rejects.toThrow('Password policy violation');
  });
});
