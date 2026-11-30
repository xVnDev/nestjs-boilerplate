import { describe, expect, it, vi } from 'vitest';
import { VerifyRecoveryCodeUseCase } from './verify-recovery-code.use-case.js';

describe('VerifyRecoveryCodeUseCase', () => {
  it('consumes valid code', async () => {
    const port = { consume: vi.fn(async () => true), issue: vi.fn(), verify: vi.fn() };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({ userId: 'u1', code: 'abc' });
    expect(res.kind).toBe('consumed');
  });

  it('rejects invalid code', async () => {
    const port = { consume: vi.fn(async () => false), issue: vi.fn(), verify: vi.fn() };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({ userId: 'u1', code: 'abc' });
    expect(res.kind).toBe('invalid');
  });
});