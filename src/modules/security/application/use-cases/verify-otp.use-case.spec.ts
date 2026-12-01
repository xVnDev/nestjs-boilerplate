import { describe, expect, it, vi } from 'vitest';
import { VerifyOtpUseCase } from './verify-otp.use-case.js';
import { OtpPurpose } from '../../domain/value-objects/otp-challenge.vo.js';

describe('VerifyOtpUseCase', () => {
  it('skips undefined/null constructor args', () => {
    expect(new VerifyOtpUseCase(undefined, null as any)).toBeDefined();
  });
  function make(
    verifyImpl: (
      code: string,
      subject: string,
      purpose: any,
    ) => Promise<boolean>,
  ) {
    const otp = {
      issue: vi.fn(),
      verify: vi.fn(verifyImpl),
      invalidate: vi.fn(),
    } as any;
    return { otp, uc: new VerifyOtpUseCase(otp) };
  }

  it('returns valid', async () => {
    const { uc } = make(async () => true);
    const res: any = await uc.execute({
      code: '123456',
      subject: 'user@example.test',
    });
    expect(res.kind).toBe('valid');
    expect(res.status).toBe('valid');
    expect(res.type).toBe('valid');
  });

  it('returns invalid', async () => {
    const { uc } = make(async () => false);
    const res: any = await uc.execute({
      code: '000000',
      subject: 'user@example.test',
    });
    expect(res.kind).toBe('invalid');
  });

  it('uses dto wrapper', async () => {
    const { otp, uc } = make(async () => true);
    await uc.execute({
      dto: { token: 'tok', email: 'a@b.com', purpose: 'registration' },
    });
    expect(otp.verify).toHaveBeenCalledWith('tok', 'a@b.com', 'registration');
  });

  it('accepts token field as code', async () => {
    const { otp, uc } = make(async () => true);
    await uc.execute({ token: 't', subject: 's' });
    expect(otp.verify).toHaveBeenCalledWith('t', 's', OtpPurpose.Login);
  });

  it('accepts destination field as subject', async () => {
    const { otp, uc } = make(async () => true);
    await uc.execute({ code: 'c', destination: 'd' });
    expect(otp.verify).toHaveBeenCalledWith('c', 'd', OtpPurpose.Login);
  });

  it('defaults purpose to Login for unknown', async () => {
    const { otp, uc } = make(async () => true);
    await uc.execute({ code: 'c', subject: 's', purpose: 'nope' });
    expect(otp.verify).toHaveBeenCalledWith('c', 's', OtpPurpose.Login);
  });

  it('supports all OtpPurpose values', async () => {
    for (const p of Object.values(OtpPurpose)) {
      const { otp, uc } = make(async () => true);
      await uc.execute({ code: 'c', subject: 's', purpose: p });
      expect(otp.verify).toHaveBeenCalledWith('c', 's', p);
    }
  });

  it('passes code/subject to otp port', async () => {
    const { otp, uc } = make(async () => false);
    await uc.execute({ code: 'abc', subject: 'user@example.test' });
    expect(otp.verify).toHaveBeenCalled();
  });

  it('resolves otp by duck-typing', async () => {
    const otp = { verify: vi.fn(async () => true), issue: vi.fn() } as any;
    const uc = new VerifyOtpUseCase(otp);
    const res: any = await uc.execute({ code: 'c', subject: 's' });
    expect(res.kind).toBe('valid');
  });
});
