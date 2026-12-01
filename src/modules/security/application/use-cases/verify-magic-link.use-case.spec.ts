import { describe, expect, it, vi } from 'vitest';
import { VerifyMagicLinkUseCase } from './verify-magic-link.use-case.js';

describe('VerifyMagicLinkUseCase', () => {
  it('skips undefined/null constructor args', () => {
    expect(new VerifyMagicLinkUseCase(undefined, null as any)).toBeDefined();
  });
  it('valid', async () => {
    const port = {
      issue: vi.fn(),
      find: vi.fn(),
      consume: vi.fn(async () => ({ subject: 'user@example.test' })),
    };
    const uc = new VerifyMagicLinkUseCase(port as any);
    const res: any = await uc.execute({ token: 'abc' });
    expect(res.kind).toBe('valid');
    expect(res.status).toBe('valid');
    expect(res.type).toBe('valid');
    expect(res.subject).toBe('user@example.test');
  });

  it('invalid', async () => {
    const port = {
      issue: vi.fn(),
      find: vi.fn(),
      consume: vi.fn(async () => null),
    };
    const uc = new VerifyMagicLinkUseCase(port as any);
    const res: any = await uc.execute({ token: 'abc' });
    expect(res.kind).toBe('invalid');
    expect(res.subject).toBeUndefined();
  });

  it('uses dto.token', async () => {
    const port = {
      issue: vi.fn(),
      find: vi.fn(),
      consume: vi.fn(async () => ({ subject: 's' })),
    };
    const uc = new VerifyMagicLinkUseCase(port as any);
    await uc.execute({ dto: { token: 'xyz' } });
    expect(port.consume).toHaveBeenCalledWith('xyz');
  });

  it('defaults empty token when missing', async () => {
    const port = {
      issue: vi.fn(),
      find: vi.fn(),
      consume: vi.fn(async () => null),
    };
    const uc = new VerifyMagicLinkUseCase(port as any);
    await uc.execute({});
    expect(port.consume).toHaveBeenCalledWith('');
  });

  it('resolves port by duck-typing', async () => {
    const port = {
      consume: vi.fn(async () => ({ subject: 's' })),
      issue: vi.fn(),
      find: vi.fn(),
    } as any;
    const uc = new VerifyMagicLinkUseCase(port);
    const res: any = await uc.execute({ token: 't' });
    expect(res.kind).toBe('valid');
  });

  it('consumed subject passed through', async () => {
    const port = {
      issue: vi.fn(),
      find: vi.fn(),
      consume: vi.fn(async () => ({ subject: 'hello@test.com' })),
    };
    const uc = new VerifyMagicLinkUseCase(port as any);
    const res: any = await uc.execute({ token: 't' });
    expect(res.subject).toBe('hello@test.com');
  });
});
