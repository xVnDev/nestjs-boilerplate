import { describe, expect, it, vi } from 'vitest';
import { RequestMagicLinkUseCase } from './request-magic-link.use-case.js';

describe('RequestMagicLinkUseCase', () => {
  it('issues and notifies', async () => {
    const tokenPort = { issue: vi.fn(async () => 'token123'), find: vi.fn(), consume: vi.fn() };
    const notifier = { send: vi.fn(async () => undefined) };
    const uc = new RequestMagicLinkUseCase(tokenPort as any, notifier as any);
    const res: any = await uc.execute({ subject: 'user@example.test' });
    expect(res.kind).toBe('requested');
    expect(tokenPort.issue).toHaveBeenCalled();
    expect(notifier.send).toHaveBeenCalled();
  });
});