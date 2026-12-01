import { describe, expect, it, vi } from 'vitest';
import { EnrollTotpUseCase } from './enroll-totp.use-case.js';

describe('EnrollTotpUseCase', () => {
  function makeTotp() {
    return {
      generateSecret: vi.fn(() => 'SECRET'),
      buildUri: vi.fn(() => 'otpauth://totp/x'),
      verify: vi.fn(async () => true),
      window: 1,
    };
  }
  function makeStore() {
    return {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => null),
      delete: vi.fn(async () => undefined),
    };
  }

  it('persists via store and returns uri', async () => {
    const totp = makeTotp();
    const store = makeStore();
    const uc = new EnrollTotpUseCase(totp, store);
    const result: any = await uc.execute({ userId: 'u1' });
    expect(result.secret).toBe('SECRET');
    expect(result.uri).toContain('otpauth');
    expect(result.requiresConfirmation).toBe(true);
    expect(store.save).toHaveBeenCalled();
  });

  it('skips null/undefined args', async () => {
    const totp = makeTotp();
    const store = makeStore();
    const uc = new EnrollTotpUseCase(
      null as any,
      undefined as any,
      totp,
      store,
    );
    const result: any = await uc.execute({ userId: 'u1' });
    expect(result.kind).toBe('enrolled');
  });

  it('resolves userId from dto', async () => {
    const totp = makeTotp();
    const store = makeStore();
    const uc = new EnrollTotpUseCase(totp, store);
    const result: any = await uc.execute({ dto: { userId: 'u2' } });
    expect(result.userId).toBe('u2');
  });

  it('resolves userId from id', async () => {
    const totp = makeTotp();
    const store = makeStore();
    const uc = new EnrollTotpUseCase(totp, store);
    const result: any = await uc.execute({ id: 'u3' });
    expect(result.userId).toBe('u3');
  });
});
