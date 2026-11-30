import { describe, expect, it, vi } from 'vitest';
import { EnrollTotpUseCase } from './enroll-totp.use-case.js';

describe('EnrollTotpUseCase', () => {
  it('persists via store and returns uri', async () => {
    const totp = {
      generateSecret: vi.fn(() => 'SECRET'),
      buildUri: vi.fn(() => 'otpauth://totp/x'),
      verify: vi.fn(async () => true),
      window: 1,
    };
    const store = {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => null),
      delete: vi.fn(async () => undefined),
    };
    const uc = new EnrollTotpUseCase(totp, store);
    const result: any = await uc.execute({ userId: 'u1' });
    expect(result.secret).toBe('SECRET');
    expect(result.uri).toContain('otpauth');
    expect(store.save).toHaveBeenCalled();
  });
});