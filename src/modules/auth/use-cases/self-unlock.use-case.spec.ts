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

  it('rejects replay', async () => {
    const resetTokens = {
      consume: vi.fn().mockResolvedValue(null),
      issue: vi.fn(),
    } as any;
    const store = { reset: vi.fn() } as any;
    const useCase = new SelfUnlockUseCase(resetTokens, store);
    const result: any = await useCase.execute({ token: 't' });
    expect(result.kind).toBe('invalidOrExpiredToken');
  });
});
