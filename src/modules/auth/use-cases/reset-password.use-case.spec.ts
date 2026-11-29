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
    const useCase = new ResetPasswordUseCase(users, hasher, resetTokens, blacklist);
    return { user, users, hasher, resetTokens, blacklist, useCase };
  }

  it('consumes token, hashes and saves password, revokes sessions', async () => {
    const { user, users, hasher, resetTokens, blacklist, useCase } = makeMocks();
    const result = await useCase.execute({ token: 'tok', newPassword: 'Password123!' });
    expect(result).toMatchObject({ kind: 'success' });
    expect(resetTokens.consume).toHaveBeenCalledWith('tok');
    expect(hasher.hash).toHaveBeenCalledWith('Password123!');
    expect(users.save).toHaveBeenCalled();
    expect(blacklist.add).toHaveBeenCalled();
  });

  it('returns invalidOrExpiredToken and does no work when token invalid', async () => {
    const { users, hasher, resetTokens, blacklist, useCase } = makeMocks(null);
    const result = await useCase.execute({ token: 'tok', newPassword: 'Password123!' });
    expect(result).toMatchObject({ kind: 'invalidOrExpiredToken' });
    expect(hasher.hash).not.toHaveBeenCalled();
    expect(users.save).not.toHaveBeenCalled();
    expect(blacklist.add).not.toHaveBeenCalled();
  });

  it('replay returns invalid result', async () => {
    const { resetTokens, useCase } = makeMocks(null);
    // First consume already happened in previous; simulate by null
    resetTokens.consume.mockResolvedValue(null);
    const result = await useCase.execute({ token: 'tok', newPassword: 'Password123!' });
    expect(result).toMatchObject({ kind: 'invalidOrExpiredToken' });
  });
});
