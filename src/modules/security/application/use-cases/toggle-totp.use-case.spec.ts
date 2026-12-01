import { describe, expect, it, vi } from 'vitest';
import { ToggleTotpUseCase } from './toggle-totp.use-case.js';

describe('ToggleTotpUseCase', () => {
  function makeEnrollment(enabled = false) {
    return {
      userId: 'u1',
      secret: 'S',
      enabled,
      enable() {
        this.enabled = true;
      },
      disable() {
        this.enabled = false;
      },
    };
  }

  it('rejects invalid code', async () => {
    const enrollment = makeEnrollment(false);
    const totp = {
      verify: vi.fn(async () => false),
      window: 1,
      generateSecret: () => 'S',
      buildUri: () => 'u',
    };
    const store = {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => enrollment),
      delete: vi.fn(async () => undefined),
    };
    const uc = new ToggleTotpUseCase(totp, store);
    const result: any = await uc.execute({ userId: 'u1', token: '000000' });
    expect(result.kind).toBe('invalidCode');
    expect(store.save).not.toHaveBeenCalled();
  });

  it('returns notEnrolled when missing', async () => {
    const totp = { verify: vi.fn(async () => true), window: 1 };
    const store = {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => null),
      delete: vi.fn(async () => undefined),
    };
    const uc = new ToggleTotpUseCase(totp, store);
    const result: any = await uc.execute({ userId: 'u1', token: '123456' });
    expect(result.kind).toBe('notEnrolled');
  });

  it('enables on valid code', async () => {
    const enrollment = makeEnrollment(false);
    const totp = {
      verify: vi.fn(async () => true),
      window: 1,
      generateSecret: () => 'S',
      buildUri: () => 'u',
    };
    const store = {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => enrollment),
      delete: vi.fn(async () => undefined),
    };
    const uc = new ToggleTotpUseCase(totp, store);
    const result: any = await uc.execute({ userId: 'u1', token: '123456' });
    expect(result.kind).toBe('toggled');
    expect(result.enabled).toBe(true);
    expect(store.save).toHaveBeenCalled();
  });

  it('disables when already enabled', async () => {
    const enrollment = makeEnrollment(true);
    const totp = {
      verify: vi.fn(async () => true),
      window: 1,
      generateSecret: () => 'S',
      buildUri: () => 'u',
    };
    const store = {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => enrollment),
      delete: vi.fn(async () => undefined),
    };
    const uc = new ToggleTotpUseCase(totp, store);
    const result: any = await uc.execute({ userId: 'u1', code: '123456' });
    expect(result.kind).toBe('toggled');
    expect(result.enabled).toBe(false);
  });

  it('skips null and undefined constructor args', async () => {
    const enrollment = makeEnrollment(false);
    const totp = {
      verify: vi.fn(async () => true),
      window: 1,
      generateSecret: () => 'S',
      buildUri: () => 'u',
    };
    const store = {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => enrollment),
      delete: vi.fn(async () => undefined),
    };
    const uc = new ToggleTotpUseCase(undefined, null, totp, store);
    const result: any = await uc.execute({ userId: 'u1', token: '123456' });
    expect(result.kind).toBe('toggled');
  });

  it('resolves userId and token from dto wrapper', async () => {
    const enrollment = makeEnrollment(false);
    const totp = { verify: vi.fn(async () => true), window: 1 };
    const store = {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => enrollment),
      delete: vi.fn(async () => undefined),
    };
    const uc = new ToggleTotpUseCase(totp, store);
    const result: any = await uc.execute({
      dto: { userId: 'u1', code: '999' },
    });
    expect(result.kind).toBe('toggled');
    expect(totp.verify).toHaveBeenCalledWith('999', 'S');
  });
});
