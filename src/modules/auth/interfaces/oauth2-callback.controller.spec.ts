/**
 * @file Unit tests for {@link OAuth2CallbackController}.
 */

import { describe, expect, it, vi } from 'vitest';
import { OAuth2CallbackController } from './oauth2-callback.controller.js';

describe('OAuth2CallbackController', () => {
  it('calls use case and issuer once', async () => {
    const user = {
      id: 'u1',
      sub: 'g:1',
      email: 'a@b.com',
      roles: ['user'],
    } as any;
    const linkOrCreate = { execute: vi.fn().mockResolvedValue(user) } as any;
    const issuer = {
      issue: vi.fn().mockResolvedValue({ accessToken: 't' }),
    } as any;
    const controller = new OAuth2CallbackController(linkOrCreate, issuer);
    const result = await controller.callback({ user: { sub: 'g:1' } as any });
    expect(linkOrCreate.execute).toHaveBeenCalledTimes(1);
    expect(issuer.issue).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ accessToken: 't' });
  });

  it('handleCallback delegates to handle', async () => {
    const user = {
      id: 'u1',
      sub: 'g:1',
      email: 'a@b.com',
      roles: undefined,
    } as any;
    const linkOrCreate = { execute: vi.fn().mockResolvedValue(user) } as any;
    const issuer = {
      issueAccessToken: vi.fn().mockResolvedValue('access'),
      issueRefreshToken: vi.fn().mockResolvedValue('refresh'),
    } as any;
    const controller = new OAuth2CallbackController(linkOrCreate, issuer);
    const result = await controller.handleCallback({
      user: { sub: 'g:1' } as any,
    });
    expect(result).toEqual({ accessToken: 'access', refreshToken: 'refresh' });
    expect(issuer.issueAccessToken).toHaveBeenCalledWith(
      expect.objectContaining({ roles: [] }),
    );
    expect(issuer.issueRefreshToken).toHaveBeenCalledTimes(1);
  });

  it('handle issues tokens when issuer has no issue method', async () => {
    const user = {
      id: 'u2',
      sub: 'g:2',
      email: 'b@b.com',
      roles: ['admin', 'user'],
    } as any;
    const linkOrCreate = { execute: vi.fn().mockResolvedValue(user) } as any;
    const issuer = {
      issueAccessToken: vi.fn().mockResolvedValue('access-2'),
      issueRefreshToken: vi.fn().mockResolvedValue('refresh-2'),
    } as any;
    const controller = new OAuth2CallbackController(linkOrCreate, issuer);
    const result = await controller.handle({ user: { sub: 'g:2' } as any });
    expect(result).toEqual({
      accessToken: 'access-2',
      refreshToken: 'refresh-2',
    });
    expect(issuer.issueAccessToken).toHaveBeenCalledWith(
      expect.objectContaining({ roles: ['admin', 'user'] }),
    );
  });

  it('uses issuer.issue when available', async () => {
    const user = {
      id: 'u3',
      sub: { toString: () => 'g:3' },
      email: 'c@b.com',
      roles: ['user'],
    } as any;
    const linkOrCreate = { execute: vi.fn().mockResolvedValue(user) } as any;
    const issuer = {
      issue: vi.fn().mockResolvedValue({ accessToken: 'issued' }),
    } as any;
    const controller = new OAuth2CallbackController(linkOrCreate, issuer);
    const result = await controller.callback({ user: { sub: 'g:3' } as any });
    expect(result).toEqual({ accessToken: 'issued' });
  });
});
