import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedException } from '@nestjs/common';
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

  it('recordFailure returns 0 and reset resolves when no store', async () => {
    const service = new LockoutGuardService(null as any, undefined);
    expect(await service.recordFailure('u')).toBe(0);
    await expect(service.reset('u')).resolves.toBeUndefined();
  });

  it('constructs store from later arg and ignores non-store', async () => {
    const store = {
      recordFailure: vi.fn().mockResolvedValue(2),
      isLocked: vi.fn().mockResolvedValue(true),
      reset: vi.fn().mockResolvedValue(undefined),
    } as any;
    const service = new LockoutGuardService('nope', null, store);
    expect(await service.isLocked('u')).toBe(true);
    expect(await service.recordFailure('u')).toBe(2);
    await service.reset('u');
    expect(store.reset).toHaveBeenCalledWith('u');
  });

  it('assertNotLocked does not throw when unlocked', async () => {
    const store = {
      recordFailure: vi.fn(),
      isLocked: vi.fn().mockResolvedValue(false),
      reset: vi.fn(),
    } as any;
    const service = new LockoutGuardService(store);
    await expect(service.assertNotLocked('u')).resolves.toBeUndefined();
  });

  it('assertNotLocked throws when locked', async () => {
    const store = {
      recordFailure: vi.fn(),
      isLocked: vi.fn().mockResolvedValue(true),
      reset: vi.fn(),
    } as any;
    const service = new LockoutGuardService(store);
    await expect(service.assertNotLocked('u')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
