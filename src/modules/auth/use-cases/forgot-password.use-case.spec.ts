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

  it('uses enqueue when produce is not available', async () => {
    const user = { id: 'user-1', email: 'a@b.com' };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const resetTokens = {
      issue: vi.fn().mockResolvedValue('token-1'),
      consume: vi.fn(),
    } as any;
    const queue = { enqueue: vi.fn().mockResolvedValue(undefined) } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens, queue);
    const result = await useCase.execute({ dto: { email: 'A@B.com ' } });
    expect(result).toMatchObject({ kind: 'sent' });
    expect(queue.enqueue).toHaveBeenCalledTimes(1);
    expect(queue.enqueue).toHaveBeenCalledWith(
      'mail',
      expect.objectContaining({ token: 'token-1' }),
    );
  });

  it('works without a queue', async () => {
    const user = { id: 'user-1', email: 'a@b.com' };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const resetTokens = {
      issue: vi.fn().mockResolvedValue('token-1'),
      consume: vi.fn(),
    } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens);
    const result = await useCase.execute({ email: 'a@b.com' });
    expect(result).toMatchObject({ kind: 'sent' });
    expect(resetTokens.issue).toHaveBeenCalled();
  });

  it('surfaces enqueue failures', async () => {
    const user = { id: 'user-1', email: 'a@b.com' };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const resetTokens = {
      issue: vi.fn().mockResolvedValue('token-1'),
      consume: vi.fn(),
    } as any;
    const queue = {
      enqueue: vi.fn().mockRejectedValue(new Error('boom2')),
    } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens, queue);
    await expect(useCase.execute({ email: 'a@b.com' })).rejects.toThrow(
      'boom2',
    );
  });

  it('handles missing user with dto email', async () => {
    const users = { findByEmail: vi.fn().mockResolvedValue(null) } as any;
    const resetTokens = { issue: vi.fn(), consume: vi.fn() } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens);
    const result = await useCase.execute({ dto: { email: 'X@Y.com' } });
    expect(result).toMatchObject({ kind: 'sent' });
    expect(users.findByEmail).toHaveBeenCalledWith('x@y.com');
  });
});

describe('ForgotPasswordUseCase coverage extras', () => {
  it('ignores null, undefined and non-matching constructor args', async () => {
    const user = { id: 'user-1', email: 'a@b.com' };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const resetTokens = {
      issue: vi.fn().mockResolvedValue('token-1'),
      consume: vi.fn(),
    } as any;
    const queue = {
      produce: vi.fn().mockResolvedValue(undefined),
    } as any;
    const useCase = new ForgotPasswordUseCase(
      undefined,
      null,
      {},
      { issue: vi.fn() },
      { enqueue: vi.fn() },
      users,
      resetTokens,
      queue,
    );
    const result = await useCase.execute(null);
    expect(result).toMatchObject({ kind: 'sent' });
    expect(users.findByEmail).toHaveBeenCalledWith('');
    expect(resetTokens.issue).toHaveBeenCalledWith('user-1', 900);
    expect(queue.produce).toHaveBeenCalledTimes(1);
  });

  it('uses a produce-only queue', async () => {
    const user = { id: 'user-1', email: 'a@b.com' };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const resetTokens = {
      issue: vi.fn().mockResolvedValue('token-1'),
      consume: vi.fn(),
    } as any;
    const queue = {
      produce: vi.fn().mockResolvedValue(undefined),
    } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens, queue);
    const result = await useCase.execute({});
    expect(result).toMatchObject({ kind: 'sent' });
    expect(queue.produce).toHaveBeenCalledTimes(1);
  });

  it('handles input with neither email nor dto fields', async () => {
    const users = { findByEmail: vi.fn().mockResolvedValue(null) } as any;
    const resetTokens = { issue: vi.fn(), consume: vi.fn() } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens);
    const result = await useCase.execute({});
    expect(result).toMatchObject({ kind: 'sent' });
    expect(users.findByEmail).toHaveBeenCalledWith('');
  });

  it('trims and lowercases the email from dto', async () => {
    const users = { findByEmail: vi.fn().mockResolvedValue(null) } as any;
    const resetTokens = { issue: vi.fn(), consume: vi.fn() } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens);
    await useCase.execute({ dto: { email: '  X@Y.com  ' } });
    expect(users.findByEmail).toHaveBeenCalledWith('x@y.com');
  });

  it('does nothing when the queue has no usable method', async () => {
    const user = { id: 'user-1', email: 'a@b.com' };
    const users = { findByEmail: vi.fn().mockResolvedValue(user) } as any;
    const resetTokens = {
      issue: vi.fn().mockResolvedValue('token-1'),
      consume: vi.fn(),
    } as any;
    const queue = { enqueue: vi.fn().mockResolvedValue(undefined) } as any;
    const useCase = new ForgotPasswordUseCase(users, resetTokens, queue);
    queue.produce = undefined;
    queue.enqueue = undefined;
    const result = await useCase.execute({ email: 'a@b.com' });
    expect(result).toMatchObject({ kind: 'sent' });
  });
});
