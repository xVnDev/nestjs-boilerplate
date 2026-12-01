import { describe, expect, it, vi } from 'vitest';
import { RequestOtpUseCase } from './request-otp.use-case.js';
import { OtpPurpose } from '../../domain/value-objects/otp-challenge.vo.js';

describe('RequestOtpUseCase', () => {
  it('skips undefined/null constructor args', () => {
    expect(new RequestOtpUseCase(undefined, null as any)).toBeDefined();
  });
  function make(overrides?: { issue?: any; send?: any }) {
    const otp = {
      issue: vi.fn(overrides?.issue ?? (async () => '123456')),
      verify: vi.fn(async () => true),
      invalidate: vi.fn(async () => undefined),
    } as any;
    const notifier = {
      send: vi.fn(overrides?.send ?? (async () => undefined)),
    } as any;
    return { otp, notifier, uc: new RequestOtpUseCase(otp, notifier) };
  }

  it('issues and notifies', async () => {
    const { otp, notifier, uc } = make();
    const res: any = await uc.execute({ subject: 'user@example.test' });
    expect(res.kind).toBe('requested');
    expect(res.status).toBe('requested');
    expect(res.type).toBe('requested');
    expect(otp.issue).toHaveBeenCalledWith(
      'user@example.test',
      OtpPurpose.Login,
    );
    expect(notifier.send).toHaveBeenCalledWith(
      'user@example.test',
      '123456',
      OtpPurpose.Login,
    );
  });

  it('uses dto wrapper', async () => {
    const { otp, uc } = make();
    await uc.execute({ dto: { email: 'a@b.com', purpose: 'mfa' } });
    expect(otp.issue).toHaveBeenCalledWith('a@b.com', OtpPurpose.Mfa);
  });

  it('accepts destination field', async () => {
    const { otp, uc } = make();
    await uc.execute({ destination: 'dest@x.com' });
    expect(otp.issue).toHaveBeenCalledWith('dest@x.com', OtpPurpose.Login);
  });

  it('defaults purpose to Login for unknown', async () => {
    const { otp, uc } = make();
    await uc.execute({ subject: 's', purpose: 'nope' });
    expect(otp.issue).toHaveBeenCalledWith('s', OtpPurpose.Login);
  });

  it('supports all OtpPurpose values', async () => {
    for (const p of Object.values(OtpPurpose)) {
      const { otp, uc } = make();
      await uc.execute({ subject: 's', purpose: p });
      expect(otp.issue).toHaveBeenCalledWith('s', p);
    }
  });

  it('does not issue when subject empty', async () => {
    const { otp, notifier, uc } = make();
    const res: any = await uc.execute({ subject: '' });
    expect(res.kind).toBe('requested');
    expect(otp.issue).not.toHaveBeenCalled();
    expect(notifier.send).not.toHaveBeenCalled();
  });

  it('does not issue when subject missing', async () => {
    const { otp, uc } = make();
    await uc.execute({});
    expect(otp.issue).not.toHaveBeenCalled();
  });

  it('swallows issue errors', async () => {
    const otp = {
      issue: vi.fn(async () => {
        throw new Error('boom');
      }),
      verify: vi.fn(),
      invalidate: vi.fn(),
    } as any;
    const notifier = { send: vi.fn() } as any;
    const uc = new RequestOtpUseCase(otp, notifier);
    const res: any = await uc.execute({ subject: 's' });
    expect(res.kind).toBe('requested');
    expect(notifier.send).not.toHaveBeenCalled();
  });

  it('swallows notifier errors', async () => {
    const otp = {
      issue: vi.fn(async () => 'code'),
      verify: vi.fn(),
      invalidate: vi.fn(),
    } as any;
    const notifier = {
      send: vi.fn(async () => {
        throw new Error('mail');
      }),
    } as any;
    const uc = new RequestOtpUseCase(otp, notifier);
    const res: any = await uc.execute({ subject: 's' });
    expect(res.kind).toBe('requested');
  });

  it('works without notifier', async () => {
    const otp = {
      issue: vi.fn(async () => 'code'),
      verify: vi.fn(),
      invalidate: vi.fn(),
    } as any;
    const uc = new RequestOtpUseCase(otp);
    const res: any = await uc.execute({ subject: 's' });
    expect(res.kind).toBe('requested');
    expect(otp.issue).toHaveBeenCalled();
  });

  it('trims? subject passed through', async () => {
    const { otp, uc } = make();
    await uc.execute({ subject: '  x  ' });
    expect(otp.issue).toHaveBeenCalledWith('  x  ', OtpPurpose.Login);
  });

  it('resolves otp/notifier by duck-typing order', async () => {
    const otp = { issue: vi.fn(async () => 'code'), verify: vi.fn() } as any;
    const notifier = { send: vi.fn(async () => undefined) } as any;
    const uc = new RequestOtpUseCase(notifier, otp);
    await uc.execute({ subject: 's' });
    expect(otp.issue).toHaveBeenCalled();
    expect(notifier.send).toHaveBeenCalled();
  });
});
