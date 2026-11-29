import { describe, expect, it, vi } from 'vitest';
import type { OAuth2ProviderPort } from '../../domain/oauth2/oauth2-provider.port.js';
import { createOAuth2Strategy } from './oauth2-strategy.factory.js';

describe('createOAuth2Strategy', () => {
  const baseConfig = {
    authorizationURL: 'https://auth.example.com/authorize',
    tokenURL: 'https://auth.example.com/token',
    clientID: 'client-id',
    clientSecret: 'client-secret',
  };

  it('maps config to passport options', () => {
    const provider: OAuth2ProviderPort = { getProfile: vi.fn() };
    const strategy: any = createOAuth2Strategy({
      ...baseConfig,
      callbackURL: 'https://app.example.com/callback',
      scope: 'openid email',
      provider,
    });
    expect(strategy).toBeTruthy();
    expect((strategy as any)._oauth2).toBeTruthy();
    expect((strategy as any).__provider).toBe(provider);
  });

  it('accepts provider passed as second argument', () => {
    const provider: OAuth2ProviderPort = { getProfile: vi.fn() };
    const strategy: any = createOAuth2Strategy(
      {
        ...baseConfig,
        callbackURL: 'https://app.example.com/callback',
      },
      provider,
    );
    expect(strategy).toBeTruthy();
    expect((strategy as any).__provider).toBe(provider);
  });

  it('throws when callbackURL missing', () => {
    const provider: OAuth2ProviderPort = { getProfile: vi.fn() };
    expect(() =>
      createOAuth2Strategy({
        ...baseConfig,
        provider,
      } as any),
    ).toThrow('callbackURL is required');
  });

  it('throws when callbackURL is blank', () => {
    const provider: OAuth2ProviderPort = { getProfile: vi.fn() };
    expect(() =>
      createOAuth2Strategy({
        ...baseConfig,
        callbackURL: '   ',
        provider,
      } as any),
    ).toThrow('callbackURL is required');
  });

  it('throws when OAuth2ProviderPort is missing', () => {
    expect(() =>
      createOAuth2Strategy({
        ...baseConfig,
        callbackURL: 'https://app.example.com/callback',
      } as any),
    ).toThrow('OAuth2ProviderPort is required');
  });

  it('delegates to getProfile', async () => {
    const profile = {
      sub: 'sub-1',
      email: 'a@b.com',
      emailVerified: true,
      provider: 'x',
      displayName: 'X',
    };
    const getProfile = vi.fn().mockResolvedValue(profile);
    const provider: OAuth2ProviderPort = { getProfile };
    const strategy: any = createOAuth2Strategy({
      ...baseConfig,
      callbackURL: 'https://app/cb',
      provider,
    });
    const done = vi.fn();
    (strategy as any)._verify('access-token', 'refresh-token', {}, done);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getProfile).toHaveBeenCalledTimes(1);
    expect(getProfile).toHaveBeenCalledWith({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    });
    expect(done).toHaveBeenCalledWith(null, profile);
  });

  it('forwards errors from getProfile to done', async () => {
    const err = new Error('boom');
    const provider: OAuth2ProviderPort = {
      getProfile: vi.fn().mockRejectedValue(err),
    };
    const strategy: any = createOAuth2Strategy({
      ...baseConfig,
      callbackURL: 'https://app/cb',
      provider,
    });
    const done = vi.fn();
    (strategy as any)._verify('access-token', 'refresh-token', {}, done);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(done).toHaveBeenCalledWith(err);
  });

  it('supports scope as array', () => {
    const provider: OAuth2ProviderPort = { getProfile: vi.fn() };
    const strategy: any = createOAuth2Strategy({
      ...baseConfig,
      callbackURL: 'https://app/cb',
      scope: ['openid', 'email'],
      provider,
    });
    expect(strategy).toBeTruthy();
    expect((strategy as any)._oauth2).toBeTruthy();
  });
});
