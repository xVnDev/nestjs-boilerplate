import {
  google,
  type AuthenticationModuleOptions,
} from '@nestjs/authentication';
import { registerAs } from '@nestjs/config';
import { z } from 'zod';

export type AuthConfig = AuthenticationModuleOptions;

/** A duration the authentication package accepts, such as `15m` or `7d`. */
type DurationString = `${number}${'ms' | 's' | 'm' | 'h' | 'd' | 'w'}`;

const durationPattern = /^\d+(?:ms|s|m|h|d|w)$/;

const duration = (
  value: string | undefined,
  fallback: DurationString,
): DurationString => {
  const candidate = value || fallback;

  if (!durationPattern.test(candidate)) {
    throw new Error(
      `Invalid duration "${candidate}": use a value such as 30s, 15m or 7d`,
    );
  }

  return candidate as DurationString;
};

/** Splits a comma-separated list, trimming entries and dropping empty ones. */
const list = (value: string | undefined): string[] =>
  (value ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

/** Joins a page path onto the public URL of the app. */
const pageUrl = (base: string, path: string): string =>
  new URL(path, base).toString();

/**
 * Whether sign-in with Google is configured: both of its client fields set.
 * The `oidc` block, the OIDC routes and the account linker only exist then,
 * because the package refuses a handler without its options.
 */
export const isOidcEnabled = (env: NodeJS.ProcessEnv = process.env): boolean =>
  Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);

/**
 * The site passkeys are bound to: its domain, the name devices show and the
 * origins that may use them. Defaults to the app's own URL, which works on
 * `localhost` and in development; set the three variables behind a proxy or
 * a custom domain.
 */
export const passkeyConfig = (
  env: NodeJS.ProcessEnv = process.env,
): { rpId: string; rpName: string; origins: string[] } => {
  const appUrl = env.APP_URL || 'http://localhost:3000';
  const origins = list(env.AUTH_PASSKEY_ORIGINS);

  return {
    rpId: env.AUTH_PASSKEY_RP_ID || new URL(appUrl).hostname,
    rpName: env.AUTH_PASSKEY_RP_NAME || env.APP_NAME || 'nestjs-boilerplate',
    origins: origins.length > 0 ? origins : [appUrl],
  };
};

/**
 * The session cookie name the package resolves from these options: the
 * configured name, or `__Host-sid` when the cookie is secure with `Path=/`
 * and no domain, `sid` otherwise.
 */
export const sessionCookieName = (
  config: Pick<AuthConfig, 'session'>,
): string => {
  const session = config.session;

  if (session?.cookieName) {
    return session.cookieName;
  }

  return (session?.cookie?.secure ?? true) ? '__Host-sid' : 'sid';
};

/**
 * Sign-in, sessions and the emailed links that prove an address.
 *
 * Web clients sign in with an `HttpOnly` session cookie; mobile and API
 * clients exchange credentials for a JWT access token and a rotating refresh
 * token. Both are issued by `@nestjs/authentication`, which fails at startup
 * when `JWT_SECRET` is missing or shorter than 32 bytes.
 *
 * The links in verification and reset mail point at `APP_URL`, because the
 * token has to come back to a page that posts it to this API.
 *
 * Sign-in with Google is enabled by `GOOGLE_CLIENT_ID` and
 * `GOOGLE_CLIENT_SECRET`; without them the `oidc` block is left out and only
 * the app's own sign-in methods stay on. Passkeys are always on, bound to
 * `APP_URL` unless `AUTH_PASSKEY_*` names another site.
 *
 * @see https://docs.nestjs.com/security/authentication
 */
export const authConfig = registerAs<AuthConfig>('auth', () => {
  const appUrl = process.env.APP_URL || 'http://localhost:3000';
  const googleClientId = process.env.GOOGLE_CLIENT_ID;
  const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

  return {
    allowInMemoryStorage: z
      .stringbool()
      .default(false)
      .parse(process.env.AUTH_ALLOW_IN_MEMORY_STORAGE),
    session: {
      // Signed out after the absolute lifetime, however active.
      absoluteTtl: duration(process.env.AUTH_SESSION_ABSOLUTE_TTL, '7d'),
      // Or after the idle lifetime, without a request.
      idleTtl: duration(process.env.AUTH_SESSION_IDLE_TTL, '1d'),
      // Writes to `lastActiveAt` are coalesced to this interval.
      touchInterval: duration(process.env.AUTH_SESSION_TOUCH_INTERVAL, '1m'),
      // Left to the package when empty: `__Host-sid` on HTTPS, `sid` otherwise.
      cookieName: process.env.AUTH_SESSION_COOKIE_NAME || undefined,
      cookie: {
        secure: z
          .stringbool()
          .default(true)
          .parse(process.env.AUTH_SESSION_COOKIE_SECURE),
        sameSite: z
          .enum(['lax', 'strict', 'none'])
          .default('lax')
          .parse(process.env.AUTH_SESSION_COOKIE_SAME_SITE),
      },
      // The same origins the CSRF protection trusts.
      trustedOrigins: list(process.env.CSRF_TRUSTED_ORIGINS),
      metadata: (request) => ({
        userAgent: request.headers['user-agent'],
        ip: request.ip,
      }),
    },
    password: {
      // scrypt cost, log2 of N. Lower it only in tests.
      logN: z.coerce
        .number()
        .int()
        .min(10)
        .max(22)
        .default(17)
        .parse(process.env.AUTH_PASSWORD_LOG_N),
    },
    accessToken: {
      key: process.env.JWT_SECRET ?? '',
      issuer: process.env.AUTH_JWT_ISSUER || appUrl,
      audience: process.env.AUTH_JWT_AUDIENCE || 'nestjs-boilerplate',
      ttl: duration(process.env.AUTH_ACCESS_TOKEN_TTL, '15m'),
    },
    refreshToken: {
      ttl: duration(process.env.AUTH_REFRESH_TOKEN_TTL, '30d'),
      absoluteTtl: duration(process.env.AUTH_REFRESH_TOKEN_ABSOLUTE_TTL, '90d'),
    },
    emailVerification: {
      url: pageUrl(
        appUrl,
        process.env.AUTH_EMAIL_VERIFICATION_PATH || '/verify-email',
      ),
    },
    passwordReset: {
      url: pageUrl(
        appUrl,
        process.env.AUTH_PASSWORD_RESET_PATH || '/reset-password',
      ),
    },
    magicLink: {
      url: pageUrl(appUrl, process.env.AUTH_MAGIC_LINK_PATH || '/magic-link'),
      ttl: duration(process.env.AUTH_MAGIC_LINK_TTL, '15m'),
      bindToBrowser: z
        .stringbool()
        .default(true)
        .parse(process.env.AUTH_MAGIC_LINK_BIND_TO_BROWSER),
      code: z
        .stringbool()
        .default(true)
        .parse(process.env.AUTH_MAGIC_LINK_CODE_ENABLED)
        ? {
            length: z.coerce
              .number()
              .int()
              .min(6)
              .max(10)
              .default(6)
              .parse(process.env.AUTH_MAGIC_LINK_CODE_LENGTH),
            maxAttempts: z.coerce
              .number()
              .int()
              .min(1)
              .default(5)
              .parse(process.env.AUTH_MAGIC_LINK_CODE_MAX_ATTEMPTS),
            maxPerEmail: z.coerce
              .number()
              .int()
              .min(1)
              .default(3)
              .parse(process.env.AUTH_MAGIC_LINK_CODE_MAX_PER_EMAIL),
            ttl: duration(process.env.AUTH_MAGIC_LINK_CODE_TTL, '15m'),
          }
        : false,
    },
    ...(list(process.env.AUTH_HANDOFF_ALLOWED_REDIRECT_URIS).length > 0
      ? {
          handoff: {
            redirectUris: list(process.env.AUTH_HANDOFF_ALLOWED_REDIRECT_URIS),
            ttl: duration(process.env.AUTH_HANDOFF_TTL, '2m'),
          },
        }
      : {}),
    // Sign-in with Google stays off until its client is configured.
    ...(googleClientId && googleClientSecret
      ? {
          oidc: {
            // The callback route of OidcController, registered with Google.
            callbackUrl: `${appUrl}/auth/oidc/:provider/callback`,
            providers: {
              google: google({
                clientId: googleClientId,
                clientSecret: googleClientSecret,
              }),
            },
          },
        }
      : {}),
    // Passkeys: the site they belong to. On by default, bound to APP_URL.
    passkey: passkeyConfig(),
    ...(list(process.env.TOTP_ENCRYPTION_KEYS).length > 0
      ? {
          mfa: {
            encryption: {
              keys: list(process.env.TOTP_ENCRYPTION_KEYS),
            },
            issuer: process.env.AUTH_MFA_ISSUER || 'nestjs-boilerplate',
            window: z.coerce
              .number()
              .int()
              .min(0)
              .max(10)
              .default(1)
              .parse(process.env.AUTH_MFA_WINDOW),
            maxAttempts: z.coerce
              .number()
              .int()
              .min(1)
              .default(5)
              .parse(process.env.AUTH_MFA_MAX_ATTEMPTS),
            lockoutWindow: duration(process.env.AUTH_MFA_LOCKOUT_WINDOW, '15m'),
            recoveryCodes: z.coerce
              .number()
              .int()
              .min(1)
              .default(10)
              .parse(process.env.AUTH_MFA_RECOVERY_CODES),
            pendingTtl: duration(process.env.AUTH_MFA_PENDING_TTL, '10m'),
          },
        }
      : {}),
  };
});
