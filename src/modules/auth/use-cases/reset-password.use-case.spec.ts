/**
 * @file Unit tests for the reset-password use case.
 */

import { describe, expect, it, vi } from 'vitest';
import { ResetPasswordUseCase } from './reset-password.use-case.js';

describe('ResetPasswordUseCase', () => {
  function makeMocks(consumeResult: any = 'user-1') {
    const user = { id: 'user-1', setPasswordHash: vi.fn() };
    const users = {
      findByEmail: vi.fn().mockResolvedValue(user),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue(consumeResult),
      issue: vi.fn(),
    } as any;
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const useCase = new ResetPasswordUseCase(
      users,
      hasher,
      resetTokens,
      blacklist,
    );
    return { user, users, hasher, resetTokens, blacklist, useCase };
  }

  it('consumes token, hashes and saves password, revokes sessions', async () => {
    const { users, hasher, resetTokens, blacklist, useCase } = makeMocks();
    const result = await useCase.execute({
      token: 'tok',
      newPassword: 'Password123!',
    });
    expect(result).toMatchObject({ kind: 'success' });
    expect(resetTokens.consume).toHaveBeenCalledWith('tok');
    expect(hasher.hash).toHaveBeenCalledWith('Password123!');
    expect(users.save).toHaveBeenCalled();
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('returns invalidOrExpiredToken and does no work when token invalid', async () => {
    const { users, hasher, blacklist, useCase } = makeMocks(null);
    const result = await useCase.execute({
      token: 'tok',
      newPassword: 'Password123!',
    });
    expect(result).toMatchObject({ kind: 'invalidOrExpiredToken' });
    expect(hasher.hash).not.toHaveBeenCalled();
    expect(users.save).not.toHaveBeenCalled();
    expect(blacklist.add).not.toHaveBeenCalled();
  });

  it('replay returns invalid result', async () => {
    const { resetTokens, useCase } = makeMocks(null);
    // First consume already happened in previous; simulate by null
    resetTokens.consume.mockResolvedValue(null);
    const result = await useCase.execute({
      token: 'tok',
      newPassword: 'Password123!',
    });
    expect(result).toMatchObject({ kind: 'invalidOrExpiredToken' });
  });
});

describe('ResetPasswordUseCase coverage extras', () => {
  it('returns invalid when user not found', async () => {
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(null),
      save: vi.fn(),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const useCase = new ResetPasswordUseCase(users, hasher, resetTokens);
    const result = await useCase.execute({ token: 'tok', newPassword: 'pw' });
    expect(result).toMatchObject({ kind: 'invalidOrExpiredToken' });
    expect(hasher.hash).not.toHaveBeenCalled();
  });

  it('reads token and password from dto', async () => {
    const user = { id: 'user-1', setPasswordHash: vi.fn() };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const useCase = new ResetPasswordUseCase(users, hasher, resetTokens);
    const result = await useCase.execute({
      dto: { token: 'dto-tok', newPassword: 'dto-pw' },
    });
    expect(result).toMatchObject({ kind: 'success' });
    expect(resetTokens.consume).toHaveBeenCalledWith('dto-tok');
    expect(hasher.hash).toHaveBeenCalledWith('dto-pw');
  });

  it('handles missing setPasswordHash method', async () => {
    const user = { id: 'user-1' } as any;
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const useCase = new ResetPasswordUseCase(users, hasher, resetTokens);
    const result = await useCase.execute({ token: 'tok', newPassword: 'pw' });
    expect(result).toMatchObject({ kind: 'success' });
    expect(user.passwordHash).toBe('hashed');
  });

  it('revokes via family repos and blacklists jti variants', async () => {
    const user = { id: 'user-1', setPasswordHash: vi.fn() };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const familyRepo = {
      revokeByUser: vi
        .fn()
        .mockResolvedValue([
          { accessTokenJti: 'jti-1' },
          { jti: 'jti-2' },
          { id: 'jti-3' },
          {},
        ]),
    } as any;
    const useCase = new ResetPasswordUseCase(
      users,
      hasher,
      resetTokens,
      familyRepo,
      blacklist,
    );
    await useCase.execute({ token: 'tok', newPassword: 'pw' });
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('handles non-array revoked value and null revoked value', async () => {
    const user = { id: 'user-1', setPasswordHash: vi.fn() };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const familyRepo = {
      revokeByUser: vi.fn().mockResolvedValue({ id: 'jti-x' }),
    } as any;
    const useCase = new ResetPasswordUseCase(
      users,
      hasher,
      resetTokens,
      familyRepo,
      blacklist,
    );
    await useCase.execute({ token: 'tok', newPassword: 'pw' });
    expect(blacklist.add).toHaveBeenCalled();

    const user2 = { id: 'user-2', setPasswordHash: vi.fn() };
    const users2 = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user2),
      save: vi.fn().mockResolvedValue(user2),
    } as any;
    const resetTokens2 = {
      consume: vi.fn().mockResolvedValue('user-2'),
      issue: vi.fn(),
    } as any;
    const familyRepo2 = {
      revokeByUser: vi.fn().mockResolvedValue(null),
    } as any;
    const useCase2 = new ResetPasswordUseCase(
      users2,
      hasher,
      resetTokens2,
      familyRepo2,
    );
    await useCase2.execute({ token: 'tok', newPassword: 'pw' });
  });

  it('revokes via revoke use cases with execute', async () => {
    const user = { id: 'user-1', setPasswordHash: vi.fn() };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const revokeUseCase = {
      execute: vi.fn().mockResolvedValue(undefined),
    } as any;
    const useCase = new ResetPasswordUseCase(
      users,
      hasher,
      resetTokens,
      revokeUseCase,
    );
    await useCase.execute({ token: 'tok', newPassword: 'pw' });
    expect(revokeUseCase.execute).toHaveBeenCalledWith({
      type: 'user',
      userId: 'user-1',
      scope: 'user',
    });
  });

  it('revokes via revocation objects variants', async () => {
    const user = { id: 'user-1', setPasswordHash: vi.fn() };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const obj1 = { revokeAll: vi.fn().mockResolvedValue(undefined) } as any;
    const obj2 = {
      revokeAllTokens: vi.fn().mockResolvedValue(undefined),
    } as any;
    const obj3 = { invalidateAll: vi.fn().mockResolvedValue(undefined) } as any;
    const useCase = new ResetPasswordUseCase(
      users,
      hasher,
      resetTokens,
      obj1,
      obj2,
      obj3,
    );
    await useCase.execute({ token: 'tok', newPassword: 'pw' });
    expect(obj1.revokeAll).toHaveBeenCalledWith('user-1');
    expect(obj2.revokeAllTokens).toHaveBeenCalledWith('user-1');
    expect(obj3.invalidateAll).toHaveBeenCalledWith('user-1');
  });

  it('falls back to blacklist-only when no revocation sources', async () => {
    const user = { id: 'user-1', setPasswordHash: vi.fn() };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const useCase = new ResetPasswordUseCase(
      users,
      hasher,
      resetTokens,
      blacklist,
    );
    await useCase.execute({ token: 'tok', newPassword: 'pw' });
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('revokes via family repo using revokeByAccount', async () => {
    const user = { id: 'user-1', setPasswordHash: vi.fn() };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const blacklist = { add: vi.fn().mockResolvedValue(undefined) } as any;
    const familyRepo = {
      revokeByAccount: vi.fn().mockResolvedValue([{ id: 'jti-acc' }]),
    } as any;
    const useCase = new ResetPasswordUseCase(
      users,
      hasher,
      resetTokens,
      familyRepo,
      blacklist,
    );
    await useCase.execute({ token: 'tok', newPassword: 'pw' });
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('ignores null, undefined and non-matching constructor args', async () => {
    const user = { id: 'user-1', setPasswordHash: vi.fn() };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const useCase = new ResetPasswordUseCase(
      undefined,
      null,
      {},
      { hash: vi.fn() },
      { issue: vi.fn() },
      { revokeByUser: 'no' },
      { add: 'no' },
      { execute: 'no' },
      { revokeAll: 'no' },
      users,
      hasher,
      resetTokens,
    );
    const result = await useCase.execute({ token: 'tok', newPassword: 'pw' });
    expect(result).toMatchObject({ kind: 'success' });
  });
});
describe('ResetPasswordUseCase policy', () => {
  function makeMocks(policy?: any) {
    const user = {
      id: 'user-1',
      passwordHash: 'old-hash',
      setPasswordHash: vi.fn(),
    };
    const users = {
      findByEmail: vi.fn(),
      findById: vi.fn().mockResolvedValue(user),
      save: vi.fn().mockResolvedValue(user),
    } as any;
    const hasher = { hash: vi.fn().mockResolvedValue('hashed') } as any;
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const args: any[] = [users, hasher, resetTokens];
    if (policy) args.push(policy);
    const useCase = new ResetPasswordUseCase(...args);
    return { users, hasher, useCase };
  }

  it('uses enforce branch', async () => {
    const enforce = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ enforce });
    await useCase.execute({ token: 't', newPassword: 'new' });
    expect(enforce).toHaveBeenCalledWith('new');
  });

  it('uses validate branch', async () => {
    const validate = vi.fn().mockResolvedValue(undefined);
    const { useCase } = makeMocks({ validate, check: vi.fn() });
    await useCase.execute({ token: 't', newPassword: 'new' });
    expect(validate).toHaveBeenCalledWith('new');
  });

  it('uses check branch success', async () => {
    const check = vi.fn().mockResolvedValue({ ok: true, reasons: [] });
    const { useCase } = makeMocks({ check });
    await useCase.execute({ token: 't', newPassword: 'new' });
    expect(check).toHaveBeenCalledWith('new');
  });

  it('throws on check branch failure', async () => {
    const check = vi
      .fn()
      .mockResolvedValue({ ok: false, reasons: ['too-short'] });
    const { useCase } = makeMocks({ check });
    await expect(
      useCase.execute({ token: 't', newPassword: 'new' }),
    ).rejects.toThrow('Password policy violation');
  });
});
