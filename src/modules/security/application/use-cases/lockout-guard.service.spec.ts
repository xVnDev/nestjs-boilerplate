import { describe, expect, it, vi } from 'vitest';
import { LockoutGuardService } from './lockout-guard.service.js';

describe('LockoutGuardService', () => {
  it('delegates to store', async () => {
    const store = {
      recordFailure: vi.fn().mockResolvedValue(1),
      isLocked: vi.fn().mockResolvedValue(false),
      reset: vi.fn().mockResolvedValue(undefined),
    } as any;
    const service = new LockoutGuardService(store);
    await service.recordFailure('u');
    expect(store.recordFailure).toHaveBeenCalledWith('u');
    expect(await service.isLocked('u')).toBe(false);
    await service.reset('u');
    expect(store.reset).toHaveBeenCalledWith('u');
  });

  it('returns false when no store', async () => {
    const service = new LockoutGuardService();
    expect(await service.isLocked('u')).toBe(false);
  });
});
