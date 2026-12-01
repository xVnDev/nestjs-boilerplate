/**
 * @file Unit tests for the MFA challenge controller.
 */

import { describe, expect, it, vi } from 'vitest';
import { MfaChallengeController } from './mfa-challenge.controller.js';

describe('MfaChallengeController', () => {
  function makeController(overrides?: {
    userId?: any;
    enrollment?: any;
    valid?: boolean;
    user?: any;
    accessToken?: string;
    refreshToken?: string;
  }) {
    const o = overrides ?? {};
    const hasEnrollment = Object.prototype.hasOwnProperty.call(o, 'enrollment');
    const hasUser = Object.prototype.hasOwnProperty.call(o, 'user');
    const challengeService = {
      consume: vi
        .fn()
        .mockImplementation((t: string) =>
          Object.prototype.hasOwnProperty.call(o, 'userId')
            ? o.userId
            : t
              ? 'u1'
              : 'u1',
        ),
    } as any;
    const totp = {
      verify: vi.fn().mockResolvedValue(o.valid ?? true),
    } as any;
    const store = {
      findByUser: vi
        .fn()
        .mockResolvedValue(
          hasEnrollment ? o.enrollment : { enabled: true, secret: 'S' },
        ),
    } as any;
    const users = {
      findById: vi.fn().mockResolvedValue(
        hasUser
          ? o.user
          : {
              sub: { toString: () => 'sub-1' },
              email: 'a@b.com',
              roles: ['user'],
            },
      ),
    } as any;
    const issuer = {
      issueAccessToken: vi.fn().mockResolvedValue(o.accessToken ?? 'access'),
      issueRefreshToken: vi.fn().mockResolvedValue(o.refreshToken ?? 'refresh'),
    } as any;
    return new MfaChallengeController(
      challengeService,
      totp,
      store,
      users,
      issuer,
    );
  }

  it('returns tokens on valid challenge', async () => {
    const controller = makeController();
    const out = await controller.verify({
      challengeToken: 'tok',
      token: '123456',
    } as any);
    expect(out.accessToken).toBe('access');
    expect(out.refreshToken).toBe('refresh');
  });

  it('returns tokens when user missing (fallbacks)', async () => {
    const controller = makeController({ user: undefined });
    (controller as any).users = {
      findById: vi.fn().mockResolvedValue(undefined),
    };
    const out = await controller.verify({
      challengeToken: 'tok',
      token: '123456',
    } as any);
    expect(out.accessToken).toBe('access');
  });

  it('returns tokens with non-array roles', async () => {
    const controller = makeController({
      user: { sub: 'raw-sub', email: 'x@y.com', roles: 'admin' },
    });
    const out = await controller.verify({
      challengeToken: 'tok',
      token: '123456',
    } as any);
    expect(out.accessToken).toBe('access');
  });

  it('throws on invalid challenge', async () => {
    const controller = makeController({ userId: null });
    await expect(
      controller.verify({ challengeToken: 'bad', token: '123456' } as any),
    ).rejects.toThrow();
  });

  it('throws when not enrolled', async () => {
    const controller = makeController({ enrollment: null });
    await expect(
      controller.verify({ challengeToken: 'tok', token: '123456' } as any),
    ).rejects.toThrow();
  });

  it('throws on invalid code', async () => {
    const controller = makeController({ valid: false });
    await expect(
      controller.verify({ challengeToken: 'tok', token: '000000' } as any),
    ).rejects.toThrow();
  });

  it('handles missing dto', async () => {
    const controller = makeController();
    (controller as any).challengeService = {
      consume: vi.fn((t: string) => (t ? 'u1' : null)),
    };
    await expect(controller.verify(undefined as any)).rejects.toThrow();
  });

  it('handles empty challenge token with consume returning userId', async () => {
    const controller = makeController();
    (controller as any).challengeService = {
      consume: vi.fn().mockReturnValue('u1'),
    };
    const out = await controller.verify({ token: '123456' } as any);
    expect(out.accessToken).toBe('access');
  });
});
