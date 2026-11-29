import { describe, expect, it, vi } from 'vitest';
import { MicrosoftOAuth2Adapter } from './microsoft-oauth2.adapter.js';
import { StandardProfileNormalizer } from '../profile-normalizer.js';

describe('MicrosoftOAuth2Adapter', () => {
  it('uses oid/mail/displayName', async () => {
    const adapter = new MicrosoftOAuth2Adapter();
    const raw = { oid: 'oid-1', mail: 'Foo@Bar.com', displayName: 'Foo' };
    const p = await adapter.getProfile({
      accessToken: 't',
      profile: raw,
    } as any);
    expect(p.sub).toBe('oid-1');
    expect(p.email).toBe('foo@bar.com');
    expect(p.displayName).toBe('Foo');
    expect(p.provider).toBe('microsoft');
  });

  it('uses sub/userPrincipalName/name', async () => {
    const adapter = new MicrosoftOAuth2Adapter();
    const raw = { sub: 's2', userPrincipalName: 'UPN@X.com', name: 'N' };
    const p = await adapter.getProfile(raw as any);
    expect(p.sub).toBe('s2');
    expect(p.email).toBe('upn@x.com');
    expect(p.displayName).toBe('N');
  });

  it('verified flag from claim', async () => {
    const adapter = new MicrosoftOAuth2Adapter();
    const raw = { oid: 'o', mail: 'm@b.com', email_verified: true };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.emailVerified).toBe(true);
  });

  it('missing verified -> false', async () => {
    const adapter = new MicrosoftOAuth2Adapter();
    const raw = { oid: 'o', mail: 'm@b.com' };
    const p = await adapter.getProfile({ profile: raw } as any);
    expect(p.emailVerified).toBe(false);
  });

  it('tenant-aware urls', () => {
    const adapter = new MicrosoftOAuth2Adapter({ tenant: 'mytenant' });
    expect(adapter.authorizationURL).toContain('mytenant');
    expect(adapter.tokenURL).toContain('mytenant');
    expect(adapter.userInfoURL).toContain('graph.microsoft');
    expect(adapter.defaultScope).toContain('User.Read');
  });

  it('common tenant default', () => {
    const adapter = new MicrosoftOAuth2Adapter();
    expect(adapter.authorizationURL).toContain('common');
    expect(adapter.tokenURL).toContain('common');
  });

  it('empty sub throws', async () => {
    const adapter = new MicrosoftOAuth2Adapter();
    await expect(
      adapter.getProfile({ profile: { sub: '', mail: 'x@y.com' } } as any),
    ).rejects.toBeTruthy();
  });

  it('normalize/mapProfile/toStandardProfile', () => {
    const adapter = new MicrosoftOAuth2Adapter();
    const raw = { oid: 'o', mail: 'M@B.com', verified: true };
    const p = adapter.normalize(raw);
    expect(p.sub).toBe('o');
    expect(adapter.mapProfile(raw).email).toBe('m@b.com');
    expect(adapter.toStandardProfile(raw).emailVerified).toBe(true);
  });

  it('createStrategy/getStrategy/defaults', () => {
    const adapter = new MicrosoftOAuth2Adapter({ callbackURL: 'http://cb' });
    expect(adapter.createStrategy()).toBeTruthy();
    expect(adapter.getStrategy()).toBeTruthy();
    expect(adapter.tenant).toBe('');
    expect(adapter.clientId).toBe('');
  });

  it('constructor with normalizer + http', async () => {
    const http = {
      get: vi.fn().mockResolvedValue({ oid: 'h', mail: 'h@b.com' }),
      request: vi.fn(),
    };
    const n = new StandardProfileNormalizer();
    const adapter = new MicrosoftOAuth2Adapter(n, http as any);
    const p = await adapter.getProfile({ accessToken: 'tok' } as any);
    expect(p.sub).toBe('h');
  });

  it('fetchProfile function', async () => {
    const fp = vi.fn().mockResolvedValue({ oid: 'f', mail: 'f@b.com' });
    const adapter = new MicrosoftOAuth2Adapter(fp as any);
    const p = await adapter.getProfile({ accessToken: 'tok' } as any);
    expect(p.sub).toBe('f');
  });

  it('idToken decode', async () => {
    const adapter = new MicrosoftOAuth2Adapter();
    const payload = { sub: 'id-oid', email: 'id@b.com', email_verified: true };
    const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const token = `x.${b64}.y`;
    const p = await adapter.getProfile({ idToken: token } as any);
    expect(p.sub).toBe('id-oid');
  });

  it('global fetch', async () => {
    const orig = global.fetch;
    global.fetch = vi.fn().mockResolvedValue({
      json: () => Promise.resolve({ oid: 'gf', mail: 'gf@b.com' }),
    }) as any;
    const adapter = new MicrosoftOAuth2Adapter();
    const p = await adapter.getProfile({ accessToken: 'tok' } as any);
    expect(p.sub).toBe('gf');
    global.fetch = orig;
  });
});
