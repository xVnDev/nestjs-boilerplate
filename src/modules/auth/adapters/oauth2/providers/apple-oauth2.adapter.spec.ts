import { describe, expect, it, vi } from 'vitest';
import { AppleOAuth2Adapter } from './apple-oauth2.adapter.js';
import { StandardProfileNormalizer } from '../profile-normalizer.js';

describe('AppleOAuth2Adapter', () => {
  it('maps sub/email/email_verified', async () => {
    const adapter = new AppleOAuth2Adapter();
    const raw = {
      sub: 'apple-sub',
      email: 'Foo@Bar.com',
      email_verified: true,
    };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.sub).toBe('apple-sub');
    expect(p.email).toBe('foo@bar.com');
    expect(p.emailVerified).toBe(true);
    expect(p.provider).toBe('apple');
  });

  it('unverified -> false', async () => {
    const adapter = new AppleOAuth2Adapter();
    const raw = { sub: 's', email: 'e@b.com', email_verified: false };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.emailVerified).toBe(false);
  });

  it('missing verified -> false (fail closed)', async () => {
    const adapter = new AppleOAuth2Adapter();
    const raw = { sub: 's', email: 'e@b.com' };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.emailVerified).toBe(false);
  });

  it('parses id_token', async () => {
    const adapter = new AppleOAuth2Adapter();
    const payload = {
      sub: 'apple-id',
      email: 'id@b.com',
      email_verified: true,
    };
    const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const token = `x.${b64}.y`;
    const p = await adapter.getProfile({ idToken: token } as any);
    expect(p.sub).toBe('apple-id');
    expect(p.emailVerified).toBe(true);
  });

  it('id_token nested in profile', async () => {
    const adapter = new AppleOAuth2Adapter();
    const payload = { sub: 'nested', email: 'n@b.com', email_verified: false };
    const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const token = `x.${b64}.y`;
    const p = await adapter.getProfile({ profile: { id_token: token } } as any);
    expect(p.sub).toBe('nested');
  });

  it('empty sub throws', async () => {
    const adapter = new AppleOAuth2Adapter();
    await expect(
      adapter.getProfile({ profile: { sub: '', email: 'x@y.com' } } as any),
    ).rejects.toBeTruthy();
  });

  it('urls/scopes', () => {
    const adapter = new AppleOAuth2Adapter();
    expect(adapter.authorizationURL).toContain('appleid.apple.com');
    expect(adapter.tokenURL).toContain('appleid.apple.com');
    expect(adapter.userInfoURL).toBe('');
    expect(adapter.defaultScope).toContain('email');
  });

  it('normalize/mapProfile/toStandardProfile', () => {
    const adapter = new AppleOAuth2Adapter();
    const raw = { sub: 'a', email: 'A@B.com', email_verified: true };
    expect(adapter.normalize(raw).sub).toBe('a');
    expect(adapter.mapProfile(raw).email).toBe('a@b.com');
    expect(adapter.toStandardProfile(raw).emailVerified).toBe(true);
  });

  it('createStrategy/defaults', () => {
    const adapter = new AppleOAuth2Adapter({ callbackURL: 'http://cb' });
    expect(adapter.createStrategy()).toBeTruthy();
    expect(adapter.getStrategy()).toBeTruthy();
    expect(adapter.teamId).toBe('');
    expect(adapter.keyId).toBe('');
    expect(adapter.privateKeyPath).toBe('');
  });

  it('constructor variants', async () => {
    const http = {
      get: vi.fn().mockResolvedValue({ sub: 'h', email: 'h@b.com' }),
      request: vi.fn(),
    };
    const n = new StandardProfileNormalizer();
    const a1 = new AppleOAuth2Adapter(n, http as any);
    expect((await a1.getProfile({ accessToken: 'tok' } as any)).sub).toBe('h');

    const fp = vi.fn().mockResolvedValue({ sub: 'f', email: 'f@b.com' });
    const a2 = new AppleOAuth2Adapter(fp as any);
    expect((await a2.getProfile({ accessToken: 'tok' } as any)).sub).toBe('f');

    const a3 = new AppleOAuth2Adapter({ httpClient: http });
    expect((await a3.getProfile({ accessToken: 'tok' } as any)).sub).toBe('h');
  });

  it('global fetch + failure', async () => {
    const orig = global.fetch;
    global.fetch = vi.fn().mockRejectedValue(new Error('net')) as any;
    await expect(
      new AppleOAuth2Adapter().getProfile({ accessToken: 'tok' } as any),
    ).rejects.toBeTruthy();
    global.fetch = orig;
  });

  it('invalid idToken decode (catch)', async () => {
    const adapter = new AppleOAuth2Adapter();
    await expect(
      adapter.getProfile({ idToken: 'not-a-jwt' } as any),
    ).rejects.toBeTruthy();
  });

  it('accessToken + idToken fallback lines', async () => {
    const adapter = new AppleOAuth2Adapter();
    await expect(
      adapter.getProfile({ accessToken: 'tok', idToken: 'not-a-jwt' } as any),
    ).rejects.toBeTruthy();
  });

  it('config object fields', () => {
    const adapter = new AppleOAuth2Adapter({
      clientID: 'cid',
      clientSecret: 'sec',
      callbackURL: 'cb',
      teamId: 't',
      keyId: 'k',
      privateKeyPath: 'p',
    });
    expect(adapter.clientId).toBe('cid');
    expect(adapter.clientSecret).toBe('sec');
    expect(adapter.callbackURL).toBe('cb');
    expect(adapter.teamId).toBe('t');
    expect(adapter.keyId).toBe('k');
    expect(adapter.privateKeyPath).toBe('p');
  });
});
