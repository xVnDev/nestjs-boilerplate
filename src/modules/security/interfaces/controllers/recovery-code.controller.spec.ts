/**
 * @file Unit tests for the recovery code controller.
 */

import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { RecoveryCodeController } from './recovery-code.controller.js';

describe('RecoveryCodeController', () => {
  function makeController(overrides?: {
    userId?: any;
    result?: any;
    user?: any;
    accessToken?: string;
    refreshToken?: string;
    recoveryCodes?: string[];
  }) {
    const o = overrides ?? {};
    const hasResult = Object.prototype.hasOwnProperty.call(o, 'result');
    const hasUser = Object.prototype.hasOwnProperty.call(o, 'user');

    const verifyUseCase = {
      execute: vi
        .fn()
        .mockResolvedValue(
          hasResult
            ? o.result
            : {
                kind: 'consumed',
                status: 'consumed',
                type: 'consumed',
                userId: 'u1',
              },
        ),
    } as any;

    const recovery = {
      invalidate: vi.fn().mockResolvedValue(undefined),
      issue: vi.fn().mockResolvedValue(o.recoveryCodes ?? ['code-1', 'code-2']),
      consume: vi.fn().mockResolvedValue(true),
      verify: vi.fn().mockResolvedValue(true),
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

    return new RecoveryCodeController(
      verifyUseCase,
      recovery,
      users,
      issuer,
      challengeService,
    );
  }

  it('returns tokens on consumed recovery code', async () => {
    const controller = makeController();
    const out = await controller.verify({
      challenge: 'tok',
      code: 'abc',
    } as any);
    expect(out.accessToken).toBe('access');
    expect(out.refreshToken).toBe('refresh');
    expect(out.tokens).toBeDefined();
  });

  it('returns tokens when user missing (fallbacks)', async () => {
    const controller = makeController({ user: undefined });
    (controller as any).users = {
      findById: vi.fn().mockResolvedValue(undefined),
    };
    const out = await controller.verify({
      challenge: 'tok',
      code: 'abc',
    } as any);
    expect(out.accessToken).toBe('access');
  });

  it('returns tokens with non-array roles', async () => {
    const controller = makeController({
      user: { sub: 'raw-sub', email: 'x@y.com', roles: 'admin' },
    });
    const out = await controller.verify({
      challenge: 'tok',
      code: 'abc',
    } as any);
    expect(out.accessToken).toBe('access');
  });

  it('returns tokens with raw sub string', async () => {
    const controller = makeController({
      user: { sub: 'raw-sub', email: 'x@y.com', roles: ['admin'] },
    });
    const out = await controller.verify({
      challenge: 'tok',
      code: 'abc',
    } as any);
    expect(out.accessToken).toBe('access');
  });

  it('throws on invalid challenge', async () => {
    const controller = makeController({ userId: null });
    await expect(
      controller.verify({ challenge: 'bad', code: 'abc' } as any),
    ).rejects.toThrow(BadRequestException);
  });

  it('throws on invalid result', async () => {
    const controller = makeController({ result: { kind: 'invalid' } });
    await expect(
      controller.verify({ challenge: 'tok', code: 'wrong' } as any),
    ).rejects.toThrow(BadRequestException);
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
    const out = await controller.verify({ code: 'abc' } as any);
    expect(out.accessToken).toBe('access');
  });

  it('accepts challengeToken field', async () => {
    const controller = makeController();
    const out = await controller.verify({
      challengeToken: 'tok',
      code: 'abc',
    } as any);
    expect(out.accessToken).toBe('access');
  });

  it('accepts mfaToken field', async () => {
    const controller = makeController();
    const out = await controller.verify({
      mfaToken: 'tok',
      code: 'abc',
    } as any);
    expect(out.accessToken).toBe('access');
  });

  it('accepts recoveryCode field', async () => {
    const controller = makeController();
    const out = await controller.verify({
      challenge: 'tok',
      recoveryCode: 'abc',
    } as any);
    expect(out.accessToken).toBe('access');
  });

  it('accepts token field as code', async () => {
    const controller = makeController();
    const out = await controller.verify({
      challenge: 'tok',
      token: 'abc',
    } as any);
    expect(out.accessToken).toBe('access');
  });

  it('regenerate returns codes with body userId', async () => {
    const controller = makeController({ recoveryCodes: ['r1', 'r2'] });
    const out = await controller.regenerate({ userId: 'u9' } as any);
    expect(out.recoveryCodes).toEqual(['r1', 'r2']);
  });

  it('regenerate throws when no userId', async () => {
    const controller = makeController();
    await expect(controller.regenerate({} as any)).rejects.toThrow(
      BadRequestException,
    );
  });

  it('regenerate uses req.user.userId', async () => {
    const controller = makeController({ recoveryCodes: ['r1'] });
    const out = await controller.regenerate(
      {} as any,
      { user: { userId: 'u7' } } as any,
    );
    expect(out.recoveryCodes).toEqual(['r1']);
  });

  it('regenerate uses req.user.id', async () => {
    const controller = makeController({ recoveryCodes: ['r1'] });
    const out = await controller.regenerate(
      {} as any,
      { user: { id: 'u8' } } as any,
    );
    expect(out.recoveryCodes).toEqual(['r1']);
  });

  it('regenerate uses body id', async () => {
    const controller = makeController({ recoveryCodes: ['r1'] });
    const out = await controller.regenerate({ id: 'u6' } as any);
    expect(out.recoveryCodes).toEqual(['r1']);
  });

  it('regenerate invalidates and issues', async () => {
    const controller = makeController({ recoveryCodes: ['r1'] });
    await controller.regenerate({ userId: 'u9' } as any);
    const recovery = (controller as any).recovery;
    expect(recovery.invalidate).toHaveBeenCalledWith('u9');
    expect(recovery.issue).toHaveBeenCalledWith('u9', 10);
  });

  it('regenerate handles missing dto', async () => {
    const controller = makeController();
    await expect(controller.regenerate(undefined as any)).rejects.toThrow();
  });
});
