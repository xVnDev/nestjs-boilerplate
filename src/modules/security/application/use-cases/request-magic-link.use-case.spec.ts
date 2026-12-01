import { describe, expect, it, vi } from 'vitest';
import { RequestMagicLinkUseCase } from './request-magic-link.use-case.js';
import { MagicLinkPurpose } from '../../domain/value-objects/magic-link-token.vo.js';

describe('RequestMagicLinkUseCase', () => {
  it('skips undefined/null constructor args', () => {
    expect(new RequestMagicLinkUseCase(undefined, null as any)).toBeDefined();
  });
  function make(overrides?: { issue?: any; send?: any }) {
    const tokenPort = {
      issue: vi.fn(overrides?.issue ?? (async () => 'token123')),
      find: vi.fn(),
      consume: vi.fn(),
    } as any;
    const notifier = {
      send: vi.fn(overrides?.send ?? (async () => undefined)),
    } as any;
    return {
      tokenPort,
      notifier,
      uc: new RequestMagicLinkUseCase(tokenPort, notifier),
    };
  }

  it('issues and notifies', async () => {
    const { tokenPort, notifier, uc } = make();
    const res: any = await uc.execute({ subject: 'user@example.test' });
    expect(res.kind).toBe('requested');
    expect(res.status).toBe('requested');
    expect(res.type).toBe('requested');
    expect(tokenPort.issue).toHaveBeenCalledWith(
      'user@example.test',
      MagicLinkPurpose.Login,
    );
    expect(notifier.send).toHaveBeenCalled();
    const [dest, url, purpose] = notifier.send.mock.calls[0];
    expect(dest).toBe('user@example.test');
    expect(String(url)).toContain('token123');
    expect(purpose).toBe(MagicLinkPurpose.Login);
  });

  it('uses dto wrapper', async () => {
    const { tokenPort, uc } = make();
    await uc.execute({ dto: { email: 'a@b.com', purpose: 'verify-email' } });
    expect(tokenPort.issue).toHaveBeenCalledWith(
      'a@b.com',
      MagicLinkPurpose.VerifyEmail,
    );
  });

  it('accepts destination field', async () => {
    const { tokenPort, uc } = make();
    await uc.execute({ destination: 'dest@x.com' });
    expect(tokenPort.issue).toHaveBeenCalledWith(
      'dest@x.com',
      MagicLinkPurpose.Login,
    );
  });

  it('defaults purpose to Login for unknown', async () => {
    const { tokenPort, uc } = make();
    await uc.execute({ subject: 's', purpose: 'nope' });
    expect(tokenPort.issue).toHaveBeenCalledWith('s', MagicLinkPurpose.Login);
  });

  it('supports all MagicLinkPurpose values', async () => {
    for (const p of Object.values(MagicLinkPurpose)) {
      const { tokenPort, uc } = make();
      await uc.execute({ subject: 's', purpose: p });
      expect(tokenPort.issue).toHaveBeenCalledWith('s', p);
    }
  });

  it('does not issue when subject empty', async () => {
    const { tokenPort, notifier, uc } = make();
    const res: any = await uc.execute({ subject: '' });
    expect(res.kind).toBe('requested');
    expect(tokenPort.issue).not.toHaveBeenCalled();
    expect(notifier.send).not.toHaveBeenCalled();
  });

  it('does not issue when subject missing', async () => {
    const { tokenPort, uc } = make();
    await uc.execute({});
    expect(tokenPort.issue).not.toHaveBeenCalled();
  });

  it('swallows issue errors', async () => {
    const tokenPort = {
      issue: vi.fn(async () => {
        throw new Error('boom');
      }),
      find: vi.fn(),
      consume: vi.fn(),
    } as any;
    const notifier = { send: vi.fn() } as any;
    const uc = new RequestMagicLinkUseCase(tokenPort, notifier);
    const res: any = await uc.execute({ subject: 's' });
    expect(res.kind).toBe('requested');
    expect(notifier.send).not.toHaveBeenCalled();
  });

  it('swallows notifier errors', async () => {
    const tokenPort = {
      issue: vi.fn(async () => 'tok'),
      find: vi.fn(),
      consume: vi.fn(),
    } as any;
    const notifier = {
      send: vi.fn(async () => {
        throw new Error('mail');
      }),
    } as any;
    const uc = new RequestMagicLinkUseCase(tokenPort, notifier);
    const res: any = await uc.execute({ subject: 's' });
    expect(res.kind).toBe('requested');
  });

  it('works without notifier', async () => {
    const tokenPort = {
      issue: vi.fn(async () => 'tok'),
      find: vi.fn(),
      consume: vi.fn(),
    } as any;
    const uc = new RequestMagicLinkUseCase(tokenPort);
    const res: any = await uc.execute({ subject: 's' });
    expect(res.kind).toBe('requested');
    expect(tokenPort.issue).toHaveBeenCalled();
  });

  it('resolves tokenPort/notifier by duck-typing order', async () => {
    const tokenPort = {
      issue: vi.fn(async () => 'tok'),
      find: vi.fn(),
      consume: vi.fn(),
    } as any;
    const notifier = { send: vi.fn(async () => undefined) } as any;
    const uc = new RequestMagicLinkUseCase(notifier, tokenPort);
    await uc.execute({ subject: 's' });
    expect(tokenPort.issue).toHaveBeenCalled();
    expect(notifier.send).toHaveBeenCalled();
  });

  it('builds verify url with token', async () => {
    const { notifier, uc } = make();
    await uc.execute({ subject: 's' });
    const url = notifier.send.mock.calls[0][1];
    expect(url).toBe(
      'http://localhost:3000/auth/magic-link/verify?token=token123',
    );
  });
});
