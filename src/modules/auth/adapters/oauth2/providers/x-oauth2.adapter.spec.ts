import { describe, expect, it, vi } from 'vitest';
import { XOAuth2Adapter } from './x-oauth2.adapter.js';
import { StandardProfileNormalizer } from '../profile-normalizer.js';

describe('XOAuth2Adapter', () => {
  it('maps data.id to string sub', async () => {
    const adapter = new XOAuth2Adapter();
    const raw = { data: { id: 99, name: 'Foo' } };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.sub).toBe('99');
    expect(p.displayName).toBe('Foo');
    expect(p.emailVerified).toBe(false);
    expect(p.provider).toBe('x');
  });

  it('uses email/verified when present', async () => {
    const adapter = new XOAuth2Adapter();
    const raw = {
      data: { id: 1, email: 'Foo@Bar.com', verified: true, username: 'u' },
    };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.email).toBe('foo@bar.com');
    expect(p.emailVerified).toBe(true);
    expect(p.displayName).toBe('u');
  });

  it('top-level fallback', async () => {
    const adapter = new XOAuth2Adapter();
    const raw = { id: 2, email: 'e@b.com', email_verified: true, name: 'N' };
    const p = await adapter.getProfile(raw as any);
    expect(p.sub).toBe('2');
    expect(p.email).toBe('e@b.com');
    expect(p.emailVerified).toBe(true);
    expect(p.displayName).toBe('N');
  });

  it('absent email -> unverified (fail closed)', async () => {
    const adapter = new XOAuth2Adapter();
    const raw = { data: { id: 3 } };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.email).toBe('');
    expect(p.emailVerified).toBe(false);
  });

  it('empty sub throws', async () => {
    const adapter = new XOAuth2Adapter();
    await expect(
      adapter.getProfile({ profile: { data: {} } } as any),
    ).rejects.toBeTruthy();
  });

  it('pkce config/urls', () => {
    const adapter = new XOAuth2Adapter({ usePkce: true });
    expect(adapter.usePkce).toBe(true);
    expect(adapter.authorizationURL).toContain('twitter.com');
    expect(adapter.tokenURL).toContain('twitter.com');
    expect(adapter.userInfoURL).toContain('users/me');
    expect(adapter.defaultScope).toContain('offline.access');
  });

  it('usePkce false default', () => {
    const adapter = new XOAuth2Adapter();
    expect(adapter.usePkce).toBe(false);
  });

  it('normalize/mapProfile/toStandardProfile', () => {
    const adapter = new XOAuth2Adapter();
    const raw = { data: { id: 5, email: 'E@B.com' } };
    expect(adapter.normalize(raw).sub).toBe('5');
    expect(adapter.mapProfile(raw).email).toBe('e@b.com');
    expect(adapter.toStandardProfile(raw).emailVerified).toBe(false);
  });

  it('createStrategy/defaults', () => {
    const adapter = new XOAuth2Adapter({ callbackURL: 'http://cb' });
    expect(adapter.createStrategy()).toBeTruthy();
    expect(adapter.getStrategy()).toBeTruthy();
    expect(adapter.clientId).toBe('');
  });

  it('constructor variants', async () => {
    const http = {
      get: vi.fn().mockResolvedValue({ data: { id: 7, email: 'h@b.com' } }),
      request: vi.fn(),
    };
    const n = new StandardProfileNormalizer();
    const a1 = new XOAuth2Adapter(n, http as any);
    expect((await a1.getProfile({ accessToken: 'tok' } as any)).sub).toBe('7');

    const fp = vi.fn().mockResolvedValue({ data: { id: 8, email: 'f@b.com' } });
    const a2 = new XOAuth2Adapter(fp as any);
    expect((await a2.getProfile({ accessToken: 'tok' } as any)).sub).toBe('8');

    const a3 = new XOAuth2Adapter({ httpClient: http });
    expect((await a3.getProfile({ accessToken: 'tok' } as any)).sub).toBe('7');
  });

  it('idToken decode + global fetch', async () => {
    const adapter = new XOAuth2Adapter();
    const payload = { sub: 'id-x', email: 'id@b.com', verified: true };
    const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const token = `x.${b64}.y`;
    expect((await adapter.getProfile({ idToken: token } as any)).sub).toBe(
      'id-x',
    );

    const orig = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      json: () => Promise.resolve({ data: { id: 11, email: 'gf@b.com' } }),
    }) as any;
    expect(
      (await new XOAuth2Adapter().getProfile({ accessToken: 'tok' } as any))
        .sub,
    ).toBe('11');
    global.fetch = orig;
  });

  it('config object', () => {
    const adapter = new XOAuth2Adapter({
      clientID: 'cid',
      clientSecret: 'sec',
      callbackURL: 'cb',
    });
    expect(adapter.clientId).toBe('cid');
    expect(adapter.clientSecret).toBe('sec');
    expect(adapter.callbackURL).toBe('cb');
  });
});
