import {
  authConfig,
  isOidcEnabled,
  passkeyConfig,
  sessionCookieName,
  type AuthConfig,
} from './auth.config.js';

const loadConfig = () => authConfig() as AuthConfig;

const originalEnv = process.env;

const envKeys = [
  'APP_URL',
  'JWT_SECRET',
  'AUTH_JWT_ISSUER',
  'AUTH_JWT_AUDIENCE',
  'AUTH_ACCESS_TOKEN_TTL',
  'AUTH_REFRESH_TOKEN_TTL',
  'AUTH_REFRESH_TOKEN_ABSOLUTE_TTL',
  'AUTH_SESSION_ABSOLUTE_TTL',
  'AUTH_SESSION_IDLE_TTL',
  'AUTH_SESSION_TOUCH_INTERVAL',
  'AUTH_SESSION_COOKIE_NAME',
  'AUTH_SESSION_COOKIE_SECURE',
  'AUTH_SESSION_COOKIE_SAME_SITE',
  'AUTH_EMAIL_VERIFICATION_PATH',
  'AUTH_PASSWORD_RESET_PATH',
  'AUTH_PASSWORD_LOG_N',
  'AUTH_ALLOW_IN_MEMORY_STORAGE',
  'CSRF_TRUSTED_ORIGINS',
  'TOTP_ENCRYPTION_KEYS',
  'AUTH_MFA_ISSUER',
  'AUTH_MFA_WINDOW',
  'AUTH_MFA_MAX_ATTEMPTS',
  'AUTH_MFA_LOCKOUT_WINDOW',
  'AUTH_MFA_RECOVERY_CODES',
  'AUTH_MFA_PENDING_TTL',
  'AUTH_MAGIC_LINK_PATH',
  'AUTH_MAGIC_LINK_TTL',
  'AUTH_MAGIC_LINK_BIND_TO_BROWSER',
  'AUTH_MAGIC_LINK_CODE_ENABLED',
  'AUTH_MAGIC_LINK_CODE_LENGTH',
  'AUTH_MAGIC_LINK_CODE_MAX_ATTEMPTS',
  'AUTH_MAGIC_LINK_CODE_MAX_PER_EMAIL',
  'AUTH_MAGIC_LINK_CODE_TTL',
  'AUTH_HANDOFF_ALLOWED_REDIRECT_URIS',
  'AUTH_HANDOFF_TTL',
  'AUTH_HANDOFF_MAX_PENDING_PER_USER',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'AUTH_PASSKEY_RP_ID',
  'AUTH_PASSKEY_RP_NAME',
  'AUTH_PASSKEY_ORIGINS',
] as const;

describe('authConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  describe('defaults', () => {
    it('signs in with a secure week-long session cookie', () => {
      const config = loadConfig();

      expect(config.session).toMatchObject({
        absoluteTtl: '7d',
        idleTtl: '1d',
        touchInterval: '1m',
        cookieName: undefined,
        cookie: { secure: true, sameSite: 'lax' },
        trustedOrigins: [],
      });
    });

    it('issues short-lived access tokens and long-lived refresh tokens', () => {
      expect(loadConfig()).toMatchObject({
        accessToken: {
          key: '',
          issuer: 'http://localhost:3000',
          audience: 'nestjs-boilerplate',
          ttl: '15m',
        },
        refreshToken: { ttl: '30d', absoluteTtl: '90d' },
        password: { logN: 17 },
        allowInMemoryStorage: false,
      });
    });

    it('points the mailed links at the app URL', () => {
      expect(loadConfig()).toMatchObject({
        emailVerification: {
          url: 'http://localhost:3000/verify-email',
        },
        passwordReset: { url: 'http://localhost:3000/reset-password' },
        magicLink: {
          url: 'http://localhost:3000/magic-link',
          ttl: '15m',
          bindToBrowser: true,
          code: {
            length: 6,
            maxAttempts: 5,
            maxPerEmail: 3,
            ttl: '15m',
          },
        },
      });
    });

    it('records the browser of each new session', () => {
      const metadata = loadConfig().session?.metadata;

      expect(
        metadata?.({
          headers: { 'user-agent': 'vitest' },
          ip: '127.0.0.1',
        }),
      ).toEqual({ userAgent: 'vitest', ip: '127.0.0.1' });
    });
  });

  describe('overrides', () => {
    it('omits MFA config when no encryption keys are configured', () => {
      expect(loadConfig().mfa).toBeUndefined();
    });

    it('keeps Google sign-in off without its client credentials', () => {
      expect(loadConfig().oidc).toBeUndefined();

      process.env.GOOGLE_CLIENT_ID = 'client';

      expect(loadConfig().oidc).toBeUndefined();
    });

    it('reports whether Google sign-in is configured', () => {
      expect(isOidcEnabled()).toBe(false);

      process.env.GOOGLE_CLIENT_ID = 'client';

      expect(isOidcEnabled()).toBe(false);

      process.env.GOOGLE_CLIENT_SECRET = 'secret';

      expect(isOidcEnabled()).toBe(true);
    });

    it('enables Google sign-in when its client credentials are configured', () => {
      process.env.APP_URL = 'https://api.example.com';
      process.env.GOOGLE_CLIENT_ID = 'client';
      process.env.GOOGLE_CLIENT_SECRET = 'secret';

      expect(loadConfig().oidc).toEqual({
        callbackUrl: 'https://api.example.com/auth/oidc/:provider/callback',
        providers: {
          google: {
            issuer: 'https://accounts.google.com',
            clientId: 'client',
            clientSecret: 'secret',
          },
        },
      });
    });

    it('binds passkeys to the app URL by default', () => {
      process.env.APP_URL = 'https://shop.example.com';

      expect(loadConfig().passkey).toEqual({
        rpId: 'shop.example.com',
        rpName: 'nestjs-boilerplate',
        origins: ['https://shop.example.com'],
      });
    });

    it('reads the passkey site from the environment', () => {
      process.env.AUTH_PASSKEY_RP_ID = 'example.com';
      process.env.AUTH_PASSKEY_RP_NAME = 'Cat Store';
      process.env.AUTH_PASSKEY_ORIGINS =
        'https://app.example.com, https://admin.example.com';

      expect(passkeyConfig()).toEqual({
        rpId: 'example.com',
        rpName: 'Cat Store',
        origins: ['https://app.example.com', 'https://admin.example.com'],
      });
    });

    it('reads MFA settings from the environment', () => {
      process.env.TOTP_ENCRYPTION_KEYS = 'a'.repeat(32) + ', ' + 'b'.repeat(32);
      process.env.AUTH_MFA_ISSUER = 'My App';
      process.env.AUTH_MFA_WINDOW = '2';
      process.env.AUTH_MFA_MAX_ATTEMPTS = '7';
      process.env.AUTH_MFA_LOCKOUT_WINDOW = '30m';
      process.env.AUTH_MFA_RECOVERY_CODES = '8';
      process.env.AUTH_MFA_PENDING_TTL = '5m';

      expect(loadConfig().mfa).toEqual({
        encryption: { keys: ['a'.repeat(32), 'b'.repeat(32)] },
        issuer: 'My App',
        window: 2,
        maxAttempts: 7,
        lockoutWindow: '30m',
        recoveryCodes: 8,
        pendingTtl: '5m',
      });
    });

    it('reads the tokens, lifetimes and links from the environment', () => {
      process.env.APP_URL = 'https://api.example.com';
      process.env.JWT_SECRET = 'a'.repeat(32);
      process.env.AUTH_JWT_ISSUER = 'https://issuer.example.com';
      process.env.AUTH_JWT_AUDIENCE = 'mobile-app';
      process.env.AUTH_ACCESS_TOKEN_TTL = '5m';
      process.env.AUTH_REFRESH_TOKEN_TTL = '7d';
      process.env.AUTH_REFRESH_TOKEN_ABSOLUTE_TTL = '30d';
      process.env.AUTH_SESSION_ABSOLUTE_TTL = '14d';
      process.env.AUTH_SESSION_IDLE_TTL = '3h';
      process.env.AUTH_SESSION_TOUCH_INTERVAL = '30s';
      process.env.AUTH_SESSION_COOKIE_NAME = 'session';
      process.env.AUTH_SESSION_COOKIE_SECURE = 'false';
      process.env.AUTH_SESSION_COOKIE_SAME_SITE = 'strict';
      process.env.AUTH_EMAIL_VERIFICATION_PATH = '/account/verify';
      process.env.AUTH_PASSWORD_RESET_PATH = '/account/reset';
      process.env.AUTH_PASSWORD_LOG_N = '10';
      process.env.AUTH_ALLOW_IN_MEMORY_STORAGE = 'true';

      expect(loadConfig()).toEqual({
        allowInMemoryStorage: true,
        session: {
          absoluteTtl: '14d',
          idleTtl: '3h',
          touchInterval: '30s',
          cookieName: 'session',
          cookie: { secure: false, sameSite: 'strict' },
          trustedOrigins: [],
          metadata: expect.any(Function),
        },
        password: { logN: 10 },
        accessToken: {
          key: 'a'.repeat(32),
          issuer: 'https://issuer.example.com',
          audience: 'mobile-app',
          ttl: '5m',
        },
        refreshToken: { ttl: '7d', absoluteTtl: '30d' },
        emailVerification: {
          url: 'https://api.example.com/account/verify',
        },
        passwordReset: { url: 'https://api.example.com/account/reset' },
        magicLink: {
          url: 'https://api.example.com/magic-link',
          ttl: '15m',
          bindToBrowser: true,
          code: {
            length: 6,
            maxAttempts: 5,
            maxPerEmail: 3,
            ttl: '15m',
          },
        },
        passkey: {
          rpId: 'api.example.com',
          rpName: 'nestjs-boilerplate',
          origins: ['https://api.example.com'],
        },
      });
    });

    it('accepts the origins the CSRF protection trusts', () => {
      process.env.CSRF_TRUSTED_ORIGINS =
        'https://app.example.com, https://admin.example.com ,';

      expect(loadConfig().session?.trustedOrigins).toEqual([
        'https://app.example.com',
        'https://admin.example.com',
      ]);
    });
  });

  describe('validation', () => {
    it.each(['soon', '15', '15 minutes'])(
      'rejects the invalid duration %s',
      (value) => {
        process.env.AUTH_ACCESS_TOKEN_TTL = value;

        expect(() => loadConfig()).toThrow(/Invalid duration/);
      },
    );

    it('rejects a scrypt cost outside the supported range', () => {
      process.env.AUTH_PASSWORD_LOG_N = '9';

      expect(() => loadConfig()).toThrow();
    });

    it('rejects an unknown cookie same-site policy', () => {
      process.env.AUTH_SESSION_COOKIE_SAME_SITE = 'always';

      expect(() => loadConfig()).toThrow();
    });
  });

  describe('sessionCookieName', () => {
    it('uses the configured cookie name', () => {
      process.env.AUTH_SESSION_COOKIE_NAME = 'session';

      expect(sessionCookieName(loadConfig())).toBe('session');
    });

    it('prefixes the default cookie with __Host- when it is secure', () => {
      expect(sessionCookieName(loadConfig())).toBe('__Host-sid');
    });

    it('keeps the unprefixed name when the cookie is not secure', () => {
      process.env.AUTH_SESSION_COOKIE_SECURE = 'false';

      expect(sessionCookieName(loadConfig())).toBe('sid');
    });

    it('defaults to the secure name without session options', () => {
      expect(sessionCookieName({})).toBe('__Host-sid');
    });
  });
});
