import { describe, expect, it, vi } from 'vitest';
import { VerifyOtpUseCase } from './verify-otp.use-case.js';

describe('VerifyOtpUseCase', () => {
  it('returns valid', async () => {
    const otp = { issue: vi.fn(), verify: vi.fn(async () => true), invalidate: vi.fn() };
    const uc = new VerifyOtpUseCase(otp as any);
    const res: any = await uc.execute({ code: '123456', subject: 'user@example.test' });
    expect(res.kind).toBe('valid');
  });

  it('returns invalid', async () => {
    const otp = { issue: vi.fn(), verify: vi.fn(async () => false), invalidate: vi.fn() };
    const uc = new VerifyOtpUseCase(otp as any);
    const res: any = await uc.execute({ code: '000000', subject: 'user@example.test' });
    expect(res.kind).toBe('invalid');
  });
});