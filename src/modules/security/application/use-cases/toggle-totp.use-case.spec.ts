import { describe, expect, it, vi } from 'vitest';
import { ToggleTotpUseCase } from './toggle-totp.use-case.js';

describe('ToggleTotpUseCase', () => {
  it('rejects invalid code', async () => {
    const enrollment = { userId: 'u1', secret: 'S', enabled: false, enable() { this.enabled = true; }, disable() { this.enabled = false; } };
    const totp = { verify: vi.fn(async () => false), window: 1, generateSecret: () => 'S', buildUri: () => 'u' };
    const store = {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => enrollment),
      delete: vi.fn(async () => undefined),
    };
    const uc = new ToggleTotpUseCase(totp, store);
    const result: any = await uc.execute({ userId: 'u1', token: '000000' });
    expect(result.kind).toBe('invalidCode');
  });

  it('enables on valid code', async () => {
    const enrollment = { userId: 'u1', secret: 'S', enabled: false, enable() { this.enabled = true; }, disable() { this.enabled = false; } };
    const totp = { verify: vi.fn(async () => true), window: 1, generateSecret: () => 'S', buildUri: () => 'u' };
    const store = {
      save: vi.fn(async () => undefined),
      findByUser: vi.fn(async () => enrollment),
      delete: vi.fn(async () => undefined),
    };
    const uc = new ToggleTotpUseCase(totp, store);
    const result: any = await uc.execute({ userId: 'u1', token: '123456' });
    expect(result.kind).toBe('toggled');
    expect(result.enabled).toBe(true);
  });
});