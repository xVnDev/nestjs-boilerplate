import { describe, expect, it, vi } from 'vitest';
import { SelfUnlockUseCase } from './self-unlock.use-case.js';

describe('SelfUnlockUseCase', () => {
  it('unlocks with valid token and consumes it', async () => {
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-1'),
      issue: vi.fn(),
    } as any;
    const store = {
      reset: vi.fn().mockResolvedValue(undefined),
      isLocked: vi.fn(),
      recordFailure: vi.fn(),
    } as any;
    const useCase = new SelfUnlockUseCase(resetTokens, store);
    const result: any = await useCase.execute({ token: 't' });
    expect(result.kind).toBe('unlocked');
    expect(resetTokens.consume).toHaveBeenCalledWith('t');
    expect(store.reset).toHaveBeenCalledWith('user-1');
  });

  it('reads token from dto', async () => {
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-2'),
      issue: vi.fn(),
    } as any;
    const useCase = new SelfUnlockUseCase(resetTokens);
    const result: any = await useCase.execute({ dto: { token: 'dt' } });
    expect(result.kind).toBe('unlocked');
    expect(resetTokens.consume).toHaveBeenCalledWith('dt');
  });

  it('unlocks without store', async () => {
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-3'),
      issue: vi.fn(),
    } as any;
    const useCase = new SelfUnlockUseCase(resetTokens, null as any);
    const result: any = await useCase.execute({ token: 't' });
    expect(result.kind).toBe('unlocked');
  });

  it('ignores non-reset and non-store args', async () => {
    const resetTokens = {
      consume: vi.fn().mockResolvedValue('user-4'),
      issue: vi.fn(),
    } as any;
    const useCase = new SelfUnlockUseCase('x', null, resetTokens);
    const result: any = await useCase.execute({ token: 't' });
    expect(result.kind).toBe('unlocked');
  });

  it('rejects replay', async () => {
    const resetTokens = {
      consume: vi.fn().mockResolvedValue(null),
      issue: vi.fn(),
    } as any;
    const store = { reset: vi.fn() } as any;
    const useCase = new SelfUnlockUseCase(resetTokens, store);
    const result: any = await useCase.execute({ token: 't' });
    expect(result.kind).toBe('invalidOrExpiredToken');
    expect(store.reset).not.toHaveBeenCalled();
  });

  it('handles missing token (empty string)', async () => {
    const resetTokens = {
      consume: vi.fn().mockResolvedValue(null),
      issue: vi.fn(),
    } as any;
    const useCase = new SelfUnlockUseCase(resetTokens);
    const result: any = await useCase.execute({});
    expect(result.kind).toBe('invalidOrExpiredToken');
    expect(resetTokens.consume).toHaveBeenCalledWith('');
  });
});
