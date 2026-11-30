import { describe, expect, it, vi } from 'vitest';
import { RequestOtpUseCase } from './request-otp.use-case.js';

describe('RequestOtpUseCase', () => {
  it('issues and notifies', async () => {
    const otp = { issue: vi.fn(async () => '123456'), verify: vi.fn(async () => true), invalidate: vi.fn(async () => undefined) };
    const notifier = { send: vi.fn(async () => undefined) };
    const uc = new RequestOtpUseCase(otp as any, notifier as any);
    const res: any = await uc.execute({ subject: 'user@example.test' });
    expect(res.kind).toBe('requested');
    expect(otp.issue).toHaveBeenCalled();
    expect(notifier.send).toHaveBeenCalled();
  });
});