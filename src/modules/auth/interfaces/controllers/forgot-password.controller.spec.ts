/**
 * @file Unit tests for the forgot-password controller.
 */

import { describe, expect, it, vi } from 'vitest';
import { ForgotPasswordController } from './forgot-password.controller.js';

describe('ForgotPasswordController', () => {
  it('returns 202 generic message', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'sent' }),
    } as any;
    const controller = new ForgotPasswordController(useCase);
    const res = await controller.forgotPassword({ email: 'a@b.com' } as any);
    expect(res).toMatchObject({ message: expect.any(String) });
    expect(useCase.execute).toHaveBeenCalled();
  });
});
