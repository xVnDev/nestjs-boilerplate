import { describe, expect, it, vi } from 'vitest';
import { GoogleOAuth2Adapter } from './google-oauth2.adapter.js';
import { StandardProfileNormalizer } from '../profile-normalizer.js';

describe('GoogleOAuth2Adapter', () => {
  it('normalizes a google profile passed via tokens.profile', async () => {
    const n = new StandardProfileNormalizer();
    const spy = vi.spyOn(n, 'normalize');
    const adapter = new GoogleOAuth2Adapter(n);
    const raw = {
      id: '123',
      emails: [{ value: 'Foo@Bar.com', verified: true }],
      displayName: 'Foo',
    };
    const p = await adapter.getProfile({
      accessToken: 't',
      profile: raw,
    } as any);
    expect(p.sub).toBe('123');
    expect(p.email).toBe('foo@bar.com');
    expect(p.emailVerified).toBe(true);
    expect(p.provider).toBe('google');
    expect(spy).toHaveBeenCalled();
  });

  it('normalizes raw profile passed directly', async () => {
    const adapter = new GoogleOAuth2Adapter();
    const raw = {
      sub: 's1',
      email: 'a@b.com',
      email_verified: false,
      name: 'N',
    };
    const p = await adapter.getProfile(raw as any);
    expect(p.sub).toBe('s1');
    expect(p.emailVerified).toBe(false);
    expect(p.displayName).toBe('N');
  });

  it('handles rawProfile/user/data token fields', async () => {
    const adapter = new GoogleOAuth2Adapter();
    const raw = { id: 'x', email: 'x@y.com' };
    for (const key of ['rawProfile', 'user', 'data']) {
      const p = await adapter.getProfile({
        accessToken: 't',
        [key]: raw,
      } as any);
      expect(p.sub).toBe('x');
    }
  });

  it('fetches via httpClient', async () => {
    const http = {
      get: vi.fn().mockResolvedValue({
        id: 'h1',
        email: 'h@b.com',
        email_verified: true,
        name: 'H',
      }),
      request: vi.fn(),
    };
    const adapter = new GoogleOAuth2Adapter(http as any);
    const p = await adapter.getProfile({ accessToken: 'tok' } as any);
    expect(http.get).toHaveBeenCalled();
    expect(p.sub).toBe('h1');
  });

  it('fetches via fetchProfile function', async () => {
    const fetchProfile = vi
      .fn()
      .mockResolvedValue({ id: 'f1', email: 'f@b.com' });
    const adapter = new GoogleOAuth2Adapter(fetchProfile as any);
    const p = await adapter.getProfile({ accessToken: 'tok' } as any);
    expect(fetchProfile).toHaveBeenCalled();
    expect(p.sub).toBe('f1');
  });

  it('fetches via options object', async () => {
    const http = {
      get: vi.fn().mockResolvedValue({ id: 'o1', email: 'o@b.com' }),
      request: vi.fn(),
    };
    const adapter = new GoogleOAuth2Adapter({
      httpClient: http,
      normalizer: new StandardProfileNormalizer(),
    });
    const p = await adapter.getProfile({ accessToken: 'tok' } as any);
    expect(p.sub).toBe('o1');
  });

  it('uses global fetch when no client', async () => {
    const originalFetch = global.fetch;
    const mockFetch = vi.fn().mockResolvedValue({
      json: () =>
        Promise.resolve({ id: 'g1', email: 'g@b.com', email_verified: true }),
    });
    global.fetch = mockFetch as any;
    const adapter = new GoogleOAuth2Adapter();
    const p = await adapter.getProfile({ accessToken: 'tok' } as any);
    expect(mockFetch).toHaveBeenCalled();
    expect(p.sub).toBe('g1');
    global.fetch = originalFetch;
  });

  it('handles idToken decode', async () => {
    const adapter = new GoogleOAuth2Adapter();
    const payload = { sub: 'id-sub', email: 'id@b.com', email_verified: true };
    const b64 = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const token = `x.${b64}.y`;
    const p = await adapter.getProfile({ idToken: token } as any);
    expect(p.sub).toBe('id-sub');
    expect(p.emailVerified).toBe(true);
  });

  it('calls normalizer.normalizeProfile when normalize missing', async () => {
    const normalizer = {
      normalizeProfile: vi.fn().mockReturnValue({
        sub: 'np',
        email: '',
        emailVerified: false,
        provider: 'google',
        displayName: '',
      }),
    };
    const adapter = new GoogleOAuth2Adapter(normalizer as any);
    const p = await adapter.getProfile({ profile: { id: '1' } } as any);
    expect(normalizer.normalizeProfile).toHaveBeenCalled();
    expect(p.sub).toBe('np');
  });

  it('throws on empty sub', async () => {
    const adapter = new GoogleOAuth2Adapter();
    await expect(
      adapter.getProfile({ profile: { sub: '', email: 'x@y.com' } } as any),
    ).rejects.toBeTruthy();
  });

  it('normalize/mapProfile/toStandardProfile aliases', () => {
    const adapter = new GoogleOAuth2Adapter();
    const raw = { id: 'a', email: 'A@B.com', email_verified: true, name: 'A' };
    const p1 = adapter.normalize(raw);
    const p2 = adapter.mapProfile(raw);
    const p3 = adapter.toStandardProfile(raw);
    expect(p1.sub).toBe('a');
    expect(p2.email).toBe('a@b.com');
    expect(p3.emailVerified).toBe(true);
  });

  it('constructor with config object (capital fields)', () => {
    const adapter = new GoogleOAuth2Adapter({
      clientID: 'cid',
      clientSecret: 'sec',
      callbackURL: 'cb',
      authorizationURL: 'auth',
      tokenURL: 'tok',
      userInfoURL: 'info',
      scope: ['s'],
    });
    expect(adapter.clientId).toBe('cid');
    expect(adapter.clientSecret).toBe('sec');
    expect(adapter.callbackURL).toBe('cb');
    expect(adapter.authorizationURL).toBe('auth');
    expect(adapter.tokenURL).toBe('tok');
    expect(adapter.userInfoURL).toBe('info');
    expect(adapter.scope).toEqual(['s']);
    expect(adapter.provider).toBe('google');
    expect(adapter.name).toBe('google');
    expect(adapter.providerName).toBe('google');
  });

  it('createStrategy/getStrategy', () => {
    const adapter = new GoogleOAuth2Adapter({ callbackURL: 'http://cb' });
    const s1 = adapter.createStrategy();
    const s2 = adapter.getStrategy();
    expect(s1).toBeTruthy();
    expect(s2).toBeTruthy();
  });

  it('defaults', () => {
    const adapter = new GoogleOAuth2Adapter();
    expect(adapter.tenant).toBe('');
    expect(adapter.teamId).toBe('');
    expect(adapter.keyId).toBe('');
    expect(adapter.privateKeyPath).toBe('');
    expect(adapter.usePkce).toBe(false);
    expect(adapter.callbackUrl).toBe('');
    expect(adapter.defaultAuthorizationURL).toContain('google');
  });

  it('options with fetchProfile and config', async () => {
    const fp = vi.fn().mockResolvedValue({ id: 'fp', email: 'fp@b.com' });
    const adapter = new GoogleOAuth2Adapter({
      fetchProfile: fp,
      config: { clientId: 'cfgid' },
    });
    expect(adapter.clientId).toBe('cfgid');
    const p = await adapter.getProfile({ accessToken: 'tok' } as any);
    expect(p.sub).toBe('fp');
  });

  it('normalizer fallback (no normalize/normalizeProfile)', async () => {
    const adapter = new GoogleOAuth2Adapter();
    adapter.normalizer = {} as any;
    const raw = { id: 'fallback', email: 'f@b.com' };
    const p = adapter.callNormalizer(adapter['extract'](raw), 'google');
    expect(p.sub).toBe('fallback');
  });

  it('decodeIdToken catch (invalid payload)', async () => {
    const adapter = new GoogleOAuth2Adapter();
    await expect(
      adapter.getProfile({ idToken: 'x.!!!.y' } as any),
    ).rejects.toBeTruthy();
  });

  it('constructor skips null/undefined/primitive args', () => {
    const adapter = new GoogleOAuth2Adapter(
      null as any,
      undefined as any,
      42 as any,
      'str' as any,
    );
    expect(adapter).toBeTruthy();
  });

  it('constructor http/httpPort options', async () => {
    const http = {
      get: vi.fn().mockResolvedValue({ id: 'hp', email: 'hp@b.com' }),
      request: vi.fn(),
    };
    const a1 = new GoogleOAuth2Adapter({ http });
    expect((await a1.getProfile({ accessToken: 'tok' } as any)).sub).toBe('hp');
    const a2 = new GoogleOAuth2Adapter({ httpPort: http });
    expect((await a2.getProfile({ accessToken: 'tok' } as any)).sub).toBe('hp');
  });

  it('isRawProfile false for non-objects', () => {
    const adapter = new GoogleOAuth2Adapter();
    expect(adapter['isRawProfile'](null)).toBe(false);
    expect(adapter['isRawProfile']('str')).toBe(false);
    expect(adapter['isRawProfile'](42)).toBe(false);
  });

  it('getProfile with non-object tokens', async () => {
    const adapter = new GoogleOAuth2Adapter();
    await expect(adapter.getProfile(null as any)).rejects.toBeTruthy();
  });

  it('normalizer property assignable', () => {
    const adapter = new GoogleOAuth2Adapter();
    const n = new StandardProfileNormalizer();
    adapter.normalizer = n;
    expect(adapter.normalizer).toBe(n);
  });

  it('global fetch failure falls back gracefully', async () => {
    const originalFetch = global.fetch;
    global.fetch = vi.fn().mockRejectedValue(new Error('net')) as any;
    const adapter = new GoogleOAuth2Adapter();
    // no raw profile, fetch fails -> source stays {} -> empty sub throws
    await expect(
      adapter.getProfile({ accessToken: 'tok' } as any),
    ).rejects.toBeTruthy();
    global.fetch = originalFetch;
  });

  it('httpClient constructor second arg', async () => {
    const http = {
      get: vi.fn().mockResolvedValue({ id: 'h2', email: 'h2@b.com' }),
      request: vi.fn(),
    };
    const n = new StandardProfileNormalizer();
    const adapter = new GoogleOAuth2Adapter(n, http as any);
    const p = await adapter.getProfile({ accessToken: 'tok' } as any);
    expect(p.sub).toBe('h2');
  });
});
