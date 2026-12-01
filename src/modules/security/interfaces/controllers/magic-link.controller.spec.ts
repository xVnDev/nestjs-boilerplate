/**
 * @file Unit tests for the magic link controller.
 */

import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { MagicLinkController } from './magic-link.controller.js';

describe('MagicLinkController', () => {
  function make(overrides?: {
    result?: any;
    user?: any;
    accessToken?: string;
    refreshToken?: string;
  }) {
    const o = overrides ?? {};
    const hasResult = Object.prototype.hasOwnProperty.call(o, 'result');
    const hasUser = Object.prototype.hasOwnProperty.call(o, 'user');

    const requestUseCase = {
      execute: vi.fn().mockResolvedValue({ kind: 'requested' }),
    } as any;
    const verifyUseCase = {
      execute: vi.fn().mockResolvedValue(
        hasResult
          ? o.result
          : {
              kind: 'valid',
              status: 'valid',
              type: 'valid',
              subject: 'a@b.com',
            },
      ),
    } as any;
    const users = {
      findByEmail: vi.fn().mockResolvedValue(
        hasUser
          ? o.user
          : {
              id: 'u1',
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

    const controller = new MagicLinkController(
      requestUseCase,
      verifyUseCase,
      users,
      issuer,
    );
    return { controller, requestUseCase, verifyUseCase, users, issuer };
  }

  it('request returns success', async () => {
    const { controller, requestUseCase } = make();
    const out = await controller.request({ subject: 'a@b.com' } as any);
    expect(out).toEqual({ success: true });
    expect(requestUseCase.execute).toHaveBeenCalledWith({
      dto: { subject: 'a@b.com' },
    });
  });

  it('request handles missing dto', async () => {
    const { controller } = make();
    const out = await controller.request();
    expect(out).toEqual({ success: true });
  });

  it('verify returns tokens on valid', async () => {
    const { controller } = make();
    const out: any = await controller.verify('token123');
    expect(out.accessToken).toBe('access');
    expect(out.refreshToken).toBe('refresh');
    expect(out.tokens).toBeDefined();
  });

  it('verify calls use case with token', async () => {
    const { controller, verifyUseCase } = make();
    await controller.verify('abc');
    expect(verifyUseCase.execute).toHaveBeenCalledWith({ token: 'abc' });
  });

  it('verify throws on invalid result', async () => {
    const { controller } = make({ result: { kind: 'invalid' } });
    await expect(controller.verify('bad')).rejects.toThrow(BadRequestException);
  });

  it('verify throws when user not found', async () => {
    const { controller } = make({ user: null });
    (controller as any).users = {
      findByEmail: vi.fn().mockResolvedValue(null),
    };
    await expect(controller.verify('token123')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('verify handles missing token', async () => {
    const { controller } = make({ result: { kind: 'invalid' } });
    await expect(controller.verify()).rejects.toThrow(BadRequestException);
  });

  it('verify handles user with non-array roles', async () => {
    const { controller } = make({
      user: { id: 'u2', sub: 'raw-sub', email: 'x@y.com', roles: 'admin' },
    });
    // result subject default 'a@b.com'; override findByEmail already returns user for any? mock returns user
    const out: any = await controller.verify('token123');
    expect(out.accessToken).toBe('access');
  });

  it('verify handles user with raw sub string', async () => {
    const { controller } = make({
      user: { id: 'u3', sub: 'raw-sub', email: 'x@y.com', roles: ['admin'] },
    });
    const out: any = await controller.verify('token123');
    expect(out.accessToken).toBe('access');
  });

  it('verify handles user missing sub toString', async () => {
    const { controller } = make({
      user: { id: 'u4', email: 'x@y.com', roles: ['user'] },
    });
    const out: any = await controller.verify('token123');
    expect(out.accessToken).toBe('access');
  });

  it('issuer called with payload', async () => {
    const { controller, issuer } = make();
    await controller.verify('token123');
    expect(issuer.issueAccessToken).toHaveBeenCalled();
    expect(issuer.issueRefreshToken).toHaveBeenCalled();
  });

  it('verify uses result.subject for lookup', async () => {
    const { controller, users } = make({
      result: {
        kind: 'valid',
        status: 'valid',
        type: 'valid',
        subject: 'X@Y.COM',
      },
    });
    await controller.verify('t');
    expect(users.findByEmail).toHaveBeenCalledWith('x@y.com');
  });
});
