import { describe, expect, it, vi } from 'vitest';
import { VerifyRecoveryCodeUseCase } from './verify-recovery-code.use-case.js';

describe('VerifyRecoveryCodeUseCase', () => {
  it('consumes valid code', async () => {
    const port = {
      consume: vi.fn(async () => true),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({ userId: 'u1', code: 'abc' });
    expect(res.kind).toBe('consumed');
    expect(port.consume).toHaveBeenCalledWith('abc', 'u1');
  });

  it('rejects invalid code', async () => {
    const port = {
      consume: vi.fn(async () => false),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({ userId: 'u1', code: 'abc' });
    expect(res.kind).toBe('invalid');
  });

  it('rejects missing userId', async () => {
    const port = {
      consume: vi.fn(async () => true),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({ code: 'abc' });
    expect(res.kind).toBe('invalid');
    expect(port.consume).not.toHaveBeenCalled();
  });

  it('rejects missing code', async () => {
    const port = {
      consume: vi.fn(async () => true),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({ userId: 'u1' });
    expect(res.kind).toBe('invalid');
    expect(port.consume).not.toHaveBeenCalled();
  });

  it('rejects empty input', async () => {
    const port = {
      consume: vi.fn(async () => true),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({});
    expect(res.kind).toBe('invalid');
  });

  it('resolves userId and code from dto wrapper', async () => {
    const port = {
      consume: vi.fn(async () => true),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({ dto: { userId: 'u2', code: 'xyz' } });
    expect(res.kind).toBe('consumed');
    expect(port.consume).toHaveBeenCalledWith('xyz', 'u2');
  });

  it('resolves recoveryCode from dto wrapper', async () => {
    const port = {
      consume: vi.fn(async () => true),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({
      dto: { userId: 'u3', recoveryCode: 'rc' },
    });
    expect(res.kind).toBe('consumed');
    expect(port.consume).toHaveBeenCalledWith('rc', 'u3');
  });

  it('skips null and undefined constructor args', async () => {
    const port = {
      consume: vi.fn(async () => true),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(undefined, null, port as any);
    const res: any = await uc.execute({ userId: 'u1', code: 'abc' });
    expect(res.kind).toBe('consumed');
  });

  it('returns status and type fields on consumed', async () => {
    const port = {
      consume: vi.fn(async () => true),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({ userId: 'u1', code: 'abc' });
    expect(res.status).toBe('consumed');
    expect(res.type).toBe('consumed');
    expect(res.userId).toBe('u1');
  });

  it('returns status and type fields on invalid', async () => {
    const port = {
      consume: vi.fn(async () => false),
      issue: vi.fn(),
      verify: vi.fn(),
    };
    const uc = new VerifyRecoveryCodeUseCase(port as any);
    const res: any = await uc.execute({ userId: 'u1', code: 'abc' });
    expect(res.status).toBe('invalid');
    expect(res.type).toBe('invalid');
  });
});
