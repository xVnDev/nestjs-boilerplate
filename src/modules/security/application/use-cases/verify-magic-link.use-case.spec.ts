import { describe, expect, it, vi } from 'vitest';
import { VerifyMagicLinkUseCase } from './verify-magic-link.use-case.js';

describe('VerifyMagicLinkUseCase', () => {
  it('valid', async () => {
    const port = { issue: vi.fn(), find: vi.fn(), consume: vi.fn(async () => ({ subject: 'user@example.test' })) };
    const uc = new VerifyMagicLinkUseCase(port as any);
    const res: any = await uc.execute({ token: 'abc' });
    expect(res.kind).toBe('valid');
    expect(res.subject).toBe('user@example.test');
  });

  it('invalid', async () => {
    const port = { issue: vi.fn(), find: vi.fn(), consume: vi.fn(async () => null) };
    const uc = new VerifyMagicLinkUseCase(port as any);
    const res: any = await uc.execute({ token: 'abc' });
    expect(res.kind).toBe('invalid');
  });
});