import { describe, expect, it, vi } from 'vitest';
import type { OAuth2ProviderPort } from '../../domain/oauth2/oauth2-provider.port.js';
import { createOAuth2Strategy } from './oauth2-strategy.factory.js';

describe('createOAuth2Strategy', () => {
  it('maps config to passport options', () => {
    const provider: OAuth2ProviderPort = { getProfile: vi.fn() };
    const strategy: any = createOAuth2Strategy(
      {
        authorizationURL: 'https://auth.example.com/authorize',
        tokenURL: 'https://auth.example.com/token',
        clientID: 'client-id',
        clientSecret: 'client-secret',
        callbackURL: 'https://app.example.com/callback',
        scope: 'openid email',
        provider,
      },
    );
    expect(strategy).toBeTruthy();
    expect((strategy as any)._oauth2).toBeTruthy();
  });

  it('throws when callbackURL missing', () => {
    const provider: OAuth2ProviderPort = { getProfile: vi.fn() };
    expect(() =>
      createOAuth2Strategy({
        authorizationURL: 'https://a',
        tokenURL: 'https://b',
        clientID: 'c',
        clientSecret: 'd',
        provider,
      } as any),
    ).toThrow();
  });

  it('delegates to getProfile', async () => {
    const profile = { sub: 'sub-1', email: 'a@b.com', emailVerified: true, provider: 'x', displayName: 'X' };
    const provider: OAuth2ProviderPort = {
      getProfile: vi.fn().mockResolvedValue(profile),
    };
    const strategy: any = createOAuth2Strategy({
      authorizationURL: 'https://a',
      tokenURL: 'https://b',
      clientID: 'c',
      clientSecret: 'd',
      callbackURL: 'https://app/cb',
      provider,
    });
    const done = vi.fn();
    await (strategy as any)._verify('access-token', 'refresh-token', {}, done);
    expect(provider.getProfile).toHaveBeenCalledTimes(1);
    expect(provider.getProfile).toHaveBeenCalledWith({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
    });
  });
});
