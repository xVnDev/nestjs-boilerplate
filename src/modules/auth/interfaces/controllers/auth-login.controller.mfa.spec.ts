/**
 * @file Unit tests for the login controller MFA challenge path.
 */

import { describe, expect, it, vi } from 'vitest';
import { AuthLoginController } from './auth-login.controller.js';

describe('AuthLoginController MFA', () => {
  it('returns mfaRequired on challenge', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({
        kind: 'mfaChallenge',
        challengeToken: 'ch-1',
        challenge: 'ch-1',
        mfaToken: 'ch-1',
      }),
    } as any;
    const controller = new AuthLoginController(useCase);
    const res = { status: vi.fn().mockReturnThis() } as any;
    const out = await controller.login(
      { email: 'a@b.com', password: 'p' } as any,
      res,
    );
    expect(out).toMatchObject({ mfaRequired: true, challengeToken: 'ch-1' });
  });

  it('returns mfaRequired with challenge field', async () => {
    const useCase = {
      execute: vi.fn().mockResolvedValue({
        kind: 'challenge',
        challenge: 'ch-2',
      }),
    } as any;
    const controller = new AuthLoginController(useCase);
    const res = { status: vi.fn().mockReturnThis() } as any;
    const out = await controller.login(
      { email: 'a@b.com', password: 'p' } as any,
      res,
    );
    expect(out).toMatchObject({ mfaRequired: true });
  });
});
