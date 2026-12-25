import request from 'supertest';
import type { TestAppContext } from './helpers/app.factory.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  resetTestState,
} from './helpers/app.factory.js';
import { DEFAULT_PASSWORD, signUp } from './helpers/auth.js';
import { cookieOf, http, testEmail } from './helpers/http.js';
import { totp } from './helpers/totp.js';

// Set before AppModule loads: the config validation fills unset variables with
// their defaults in `process.env` during import, which would hide an empty
// `AUTH_MFA_MAX_ATTEMPTS` from the checks below.
vi.hoisted(() => {
  if (!(process.env.TOTP_ENCRYPTION_KEYS ?? '').trim()) {
    process.env.TOTP_ENCRYPTION_KEYS =
      'test-totp-encryption-key-at-least-32-chars!!';
  }
  // Keep lockout test fast/deterministic.
  if (!(process.env.AUTH_MFA_MAX_ATTEMPTS ?? '').trim()) {
    process.env.AUTH_MFA_MAX_ATTEMPTS = '3';
  }
});
const enabled = isDbE2eEnabled();

describe.skipIf(!enabled)('Auth MFA (e2e)', () => {
  let ctx: TestAppContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  beforeEach(async () => {
    await resetTestState(ctx);
  });

  async function enrollAndConfirm(cookie: string): Promise<{
    secret: string;
    recoveryCodes: string[];
    // Confirming rotates the session, so callers need the new cookie.
    cookie: string;
  }> {
    const enrolled = await request(http(ctx.app))
      .post('/auth/mfa/enroll')
      .set('Cookie', cookie)
      .expect(201);
    const secret = enrolled.body.secret as string;
    const confirmed = await request(http(ctx.app))
      .post('/auth/mfa/confirm')
      .set('Cookie', cookie)
      .send({ code: totp(secret) })
      .expect(200);
    return {
      secret,
      recoveryCodes: confirmed.body.recoveryCodes as string[],
      cookie: cookieOf(confirmed),
    };
  }

  it('enrolls, confirms, requires MFA on sign-in, and verifies with TOTP', async () => {
    const address = testEmail('mfa');
    const { cookie } = await signUp(ctx, address);

    const { secret, recoveryCodes } = await enrollAndConfirm(cookie);
    expect(recoveryCodes).toHaveLength(10);

    // Password is correct but session is pending MFA until verified.
    const signIn = await request(http(ctx.app))
      .post('/auth/sign-in')
      .send({ email: address, password: DEFAULT_PASSWORD })
      .expect(200);
    expect(signIn.body.mfaRequired).toBe(true);
    // The password was right, so the account is returned even though the
    // session is still pending the second factor.
    expect(signIn.body.user.email).toBe(address);

    const pendingCookie = cookieOf(signIn);
    // Each TOTP step works once, so use the next step already accepted by the
    // verifier's ±30s window instead of the code spent during confirmation.
    const verify = await request(http(ctx.app))
      .post('/auth/mfa/verify')
      .set('Cookie', pendingCookie)
      .send({ code: totp(secret, Date.now() + 30_000) })
      .expect(200);
    expect(verify.body.user.email).toBe(address);

    // Verification rotates the session, so the new cookie is the usable one.
    await request(http(ctx.app))
      .get('/me')
      .set('Cookie', cookieOf(verify))
      .expect(200);
  });

  it('accepts a recovery code once and rejects reuse', async () => {
    const address = testEmail('mfa-recovery');
    const { cookie } = await signUp(ctx, address);
    const { recoveryCodes } = await enrollAndConfirm(cookie);
    const recovery = recoveryCodes[0];

    const signIn = await request(http(ctx.app))
      .post('/auth/sign-in')
      .send({ email: address, password: DEFAULT_PASSWORD })
      .expect(200);

    await request(http(ctx.app))
      .post('/auth/mfa/verify')
      .set('Cookie', cookieOf(signIn))
      .send({ recoveryCode: recovery })
      .expect(200);

    // Same recovery code cannot be reused.
    const signIn2 = await request(http(ctx.app))
      .post('/auth/sign-in')
      .send({ email: address, password: DEFAULT_PASSWORD })
      .expect(200);
    await request(http(ctx.app))
      .post('/auth/mfa/verify')
      .set('Cookie', cookieOf(signIn2))
      .send({ recoveryCode: recovery })
      .expect(401);
  });

  it('locks out verification after too many invalid TOTP attempts', async () => {
    const address = testEmail('mfa-lockout');
    const { cookie } = await signUp(ctx, address);
    const { secret } = await enrollAndConfirm(cookie);

    const signIn = await request(http(ctx.app))
      .post('/auth/sign-in')
      .send({ email: address, password: DEFAULT_PASSWORD })
      .expect(200);
    const pendingCookie = cookieOf(signIn);

    // Exhaust attempts (AUTH_MFA_MAX_ATTEMPTS=3).
    for (let i = 0; i < 3; i += 1) {
      await request(http(ctx.app))
        .post('/auth/mfa/verify')
        .set('Cookie', pendingCookie)
        .send({ code: '000000' })
        .expect(401);
    }

    // Even the correct code is rejected while locked out.
    await request(http(ctx.app))
      .post('/auth/mfa/verify')
      .set('Cookie', pendingCookie)
      .send({ code: totp(secret) })
      .expect(401);
  });

  it('rejects an API key on an MFA-required route', async () => {
    const address = testEmail('mfa-apikey');
    const { cookie } = await signUp(ctx, address);

    // Create API key while only session-auth is active.
    const created = await request(http(ctx.app))
      .post('/auth/api-keys')
      .set('Cookie', cookie)
      .send({ name: 'test' })
      .expect(201);
    const apiKey = created.body.key as string;

    // Enroll + confirm MFA. The confirmation rotates the browser session.
    const { secret, cookie: verifiedCookie } = await enrollAndConfirm(cookie);

    // Sanity: session owner can call the MFA-required route.
    await request(http(ctx.app))
      .post('/auth/mfa/replace')
      .set('Cookie', verifiedCookie)
      .send()
      .expect(201);

    // Re-confirm replacement to keep state clean (optional path exercised above).

    // API key cannot satisfy an MFA-verified route (replace requires mfa:true).
    // Re-enroll/confirm not needed; call replace with api key should be rejected.
    const res = await request(http(ctx.app))
      .post('/auth/mfa/replace')
      .set('Authorization', `Bearer ${apiKey}`)
      .send();
    expect([401, 403]).toContain(res.status);
    expect(secret).toEqual(expect.any(String));
  });
});
