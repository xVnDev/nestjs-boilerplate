/**
 * @file Unit tests for the forgot-password use case.
 */

import { describe, expect, it, vi } from 'vitest';
import { ForgotPasswordUseCase } from './forgot-password.use-case.js';

describe('ForgotPasswordUseCase', () => {
  function makeMocks() {
    const user = { id: 'user-1', email: 'a@b.com' };
    const users = {
      findByEmail: vi.fn().mockResolvedValue(user),
    } as any;
    const resetTokens = {
      issue: vi.fn().mockResolvedValue('token-1'),
      consume: vi.fn().mockResolvedValue('user-1'),
    } as any;
    const queue = {
      enqueue: vi.fn().mockResolvedValue(undefined),
      produce: vi.fn().mockResolvedValue(undefined),
    } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens, queue);
    return { user, users, resetTokens, queue, useCase };
  }

  it('issues a token and enqueues mail for a known email', async () => {
    const { users, resetTokens, queue, useCase } = makeMocks();
    const result = await useCase.execute({ email: 'a@b.com' });
    expect(result).toMatchObject({ kind: 'sent' });
    expect(resetTokens.issue).toHaveBeenCalledTimes(1);
    expect(resetTokens.issue).toHaveBeenCalledWith('user-1', 900);
    expect(queue.produce).toHaveBeenCalledTimes(1);
    expect(queue.produce).toHaveBeenCalledWith(
      'mail',
      expect.objectContaining({ token: 'token-1', userId: 'user-1' }),
    );
    expect(users.findByEmail).toHaveBeenCalledWith('a@b.com');
  });

  it('returns generic success with no side effects for unknown email', async () => {
    const { users, resetTokens, queue, useCase } = makeMocks();
    users.findByEmail.mockResolvedValue(null);
    const result = await useCase.execute({ email: 'missing@b.com' });
    expect(result).toMatchObject({ kind: 'sent' });
    expect(resetTokens.issue).not.toHaveBeenCalled();
    expect(queue.produce).not.toHaveBeenCalled();
    expect(queue.enqueue).not.toHaveBeenCalled();
  });

  it('surfaces queue failures', async () => {
    const { queue, useCase } = makeMocks();
    queue.produce.mockRejectedValue(new Error('boom'));
    queue.enqueue.mockRejectedValue(new Error('boom'));
    await expect(useCase.execute({ email: 'a@b.com' })).rejects.toThrow('boom');
  });
});
