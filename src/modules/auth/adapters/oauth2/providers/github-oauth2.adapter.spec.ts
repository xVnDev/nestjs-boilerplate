import { describe, expect, it, vi } from 'vitest';
import { GitHubOAuth2Adapter } from './github-oauth2.adapter.js';
import { StandardProfileNormalizer } from '../profile-normalizer.js';

describe('GitHubOAuth2Adapter', () => {
  it('maps numeric id to string sub', async () => {
    const adapter = new GitHubOAuth2Adapter();
    const raw = { id: 42, email: 'Foo@Bar.com', name: 'Foo' };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.sub).toBe('42');
    expect(p.email).toBe('foo@bar.com');
    expect(p.emailVerified).toBe(false);
    expect(p.displayName).toBe('Foo');
    expect(p.provider).toBe('github');
  });

  it('uses emails array primary', async () => {
    const adapter = new GitHubOAuth2Adapter();
    const raw = {
      id: 7,
      emails: [
        { email: 'p@b.com', primary: true, verified: true },
        { email: 's@b.com', verified: false },
      ],
    };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.email).toBe('p@b.com');
    expect(p.emailVerified).toBe(true);
  });

  it('verified_email flag', async () => {
    const adapter = new GitHubOAuth2Adapter();
    const raw = {
      id: 1,
      email: 'e@b.com',
      verified_email: true,
      login: 'login',
    };
    const p = await adapter.getProfile(raw as any);
    expect(p.emailVerified).toBe(true);
    expect(p.displayName).toBe('login');
  });

  it('empty sub throws (empty id)', async () => {
    const adapter = new GitHubOAuth2Adapter();
    // id undefined -> sub '' -> throws
    await expect(
      adapter.getProfile({ profile: { email: 'x@y.com' } } as any),
    ).rejects.toBeTruthy();
  });

  it('urls/scopes', () => {
    const adapter = new GitHubOAuth2Adapter();
    expect(adapter.authorizationURL).toContain('github.com');
    expect(adapter.tokenURL).toContain('access_token');
    expect(adapter.userInfoURL).toContain('api.github.com');
    expect(adapter.defaultScope).toContain('user:email');
  });

  it('normalize/mapProfile/toStandardProfile', () => {
    const adapter = new GitHubOAuth2Adapter();
    const raw = { id: 9, email: 'E@B.com' };
    expect(adapter.normalize(raw).sub).toBe('9');
    expect(adapter.mapProfile(raw).email).toBe('e@b.com');
    expect(adapter.toStandardProfile(raw).emailVerified).toBe(false);
  });

  it('createStrategy/defaults', () => {
    const adapter = new GitHubOAuth2Adapter({ callbackURL: 'http://cb' });
    expect(adapter.createStrategy()).toBeTruthy();
    expect(adapter.getStrategy()).toBeTruthy();
    expect(adapter.clientId).toBe('');
  });

  it('constructor normalizer+http+fetchProfile', async () => {
    const http = {
      get: vi.fn().mockResolvedValue({ id: 5, email: 'h@b.com' }),
      request: vi.fn(),
    };
    const n = new StandardProfileNormalizer();
    const a1 = new GitHubOAuth2Adapter(n, http as any);
    expect((await a1.getProfile({ accessToken: 'tok' } as any)).sub).toBe('5');

    const fp = vi.fn().mockResolvedValue({ id: 6, email: 'f@b.com' });
    const a2 = new GitHubOAuth2Adapter(fp as any);
    expect((await a2.getProfile({ accessToken: 'tok' } as any)).sub).toBe('6');

    const a3 = new GitHubOAuth2Adapter({ httpClient: http });
    expect((await a3.getProfile({ accessToken: 'tok' } as any)).sub).toBe('5');
  });

  it('idToken decode + global fetch', async () => {
    const adapter = new GitHubOAuth2Adapter();
    const payload = { sub: 'id-gh', email: 'id@b.com', email_verified: true };
    const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const token = `x.${b64}.y`;
    expect((await adapter.getProfile({ idToken: token } as any)).sub).toBe(
      'id-gh',
    );

    const orig = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      json: () => Promise.resolve({ id: 11, email: 'gf@b.com' }),
    }) as any;
    expect(
      (
        await new GitHubOAuth2Adapter().getProfile({
          accessToken: 'tok',
        } as any)
      ).sub,
    ).toBe('11');
    global.fetch = orig;
  });
});
