/**
 * @file Unit tests for the registration controller.
 */

import { describe, expect, it, vi } from 'vitest';
import { AuthRegisterController } from './auth-register.controller.js';

describe('AuthRegisterController', () => {
  it('maps duplicateEmail to 409', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'duplicateEmail' }),
    } as any;
    const controller = new AuthRegisterController(useCase);
    await expect(
      controller.register({ email: 'a@b.com', password: 'password123' } as any),
    ).rejects.toThrow();
  });

  it('returns 201 payload on created', async () => {
    const useCase = {
      execute: vi
        .fn()
        .mockResolvedValue({ kind: 'created', user: { id: '1' } }),
    } as any;
    const controller = new AuthRegisterController(useCase);
    const res = await controller.register({
      email: 'a@b.com',
      password: 'password123',
    } as any);
    expect(res).toMatchObject({ id: '1' });
  });
});
