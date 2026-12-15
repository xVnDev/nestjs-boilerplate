import request from 'supertest';
import type { Response } from 'supertest';
import type { TestAppContext } from './helpers/app.factory.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  resetTestState,
} from './helpers/app.factory.js';
import { signUp, verificationToken } from './helpers/auth.js';
import { cookieOf, http, testEmail, waitForMail } from './helpers/http.js';
import { MagicLinkMail } from '../src/mail/mails/magic-link.mail.js';

const enabled = isDbE2eEnabled();
if (enabled) {
  // This suite exercises codes and browser binding; keep the guess budget and
  // the pending-code cap small so the cooldown cases stay fast and exact.
  process.env.AUTH_MAGIC_LINK_CODE_ENABLED = 'true';
  process.env.AUTH_MAGIC_LINK_BIND_TO_BROWSER = 'true';
  process.env.AUTH_MAGIC_LINK_CODE_MAX_ATTEMPTS = '2';
  process.env.AUTH_MAGIC_LINK_CODE_MAX_PER_EMAIL = '1';
}

describe.skipIf(!enabled)('Auth magic link (e2e)', () => {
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

  /** The transaction secret is what binds a mail to the browser that asked. */
  const txCookieOf = (response: Response): string => {
    const cookie = response
      .get('Set-Cookie')
      ?.find((value) => value.startsWith('__Host-magic_link_tx='));

    if (!cookie) {
      throw new Error('The magic-link request set no transaction cookie');
    }

    return cookie.split(';')[0] ?? '';
  };

  async function verifiedUser(label: string): Promise<string> {
    const address = testEmail(label);
    await signUp(ctx, address);
    const token = await verificationToken(ctx, address);

    await request(http(ctx.app))
      .post('/auth/email/verify')
      .send({ token })
      .expect(204);

    return address;
  }

  async function requestLink(address: string, redirectTo?: string) {
    const response = await request(http(ctx.app))
      .post('/auth/magic-link')
      .send({ email: address, ...(redirectTo ? { redirectTo } : {}) })
      .expect(200);
    expect(response.body).toEqual({ ok: true });

    const mail = await waitForMail(ctx.mailbox, {
      to: address,
      mail: MagicLinkMail,
    });
    const token = mail.link('/magic-link').searchParams.get('token');
    if (!token) {
      throw new Error('The magic-link mail carries no token');
    }

    return {
      token,
      code: mail.text?.match(/\b\d{6}\b/)?.[0],
      txCookie: txCookieOf(response),
      mail,
    };
  }

  it('signs the requesting browser in with the link and spends it once', async () => {
    const address = await verifiedUser('magic-consume');
    const { token, txCookie } = await requestLink(address, '/welcome');

    const consumed = await request(http(ctx.app))
      .post('/auth/magic-link/consume')
      .set('Cookie', txCookie)
      .send({ token })
      .expect(200);
    expect(consumed.body).toMatchObject({ ok: true, redirectTo: '/welcome' });

    const me = await request(http(ctx.app))
      .get('/me')
      .set('Cookie', cookieOf(consumed))
      .expect(200);
    expect(me.body).toMatchObject({ email: address });

    await request(http(ctx.app))
      .post('/auth/magic-link/consume')
      .set('Cookie', txCookie)
      .send({ token })
      .expect(401);
  });

  it('refuses a link or code presented outside the requesting browser', async () => {
    const address = await verifiedUser('magic-browser');
    const { token, code, txCookie } = await requestLink(address);
    if (!code) {
      throw new Error('The magic-link mail carries no code');
    }

    const elsewhere = await request(http(ctx.app))
      .post('/auth/magic-link/consume')
      .send({ token })
      .expect(401);
    expect(elsewhere.body).toMatchObject({
      statusCode: 401,
      errorCode: 'not_this_browser',
    });

    const codeElsewhere = await request(http(ctx.app))
      .post('/auth/magic-link/code')
      .send({ email: address, code })
      .expect(401);
    expect(codeElsewhere.body).toMatchObject({
      errorCode: 'not_this_browser',
    });

    // A refusal burns nothing: the browser that asked can still use the code.
    const signed = await request(http(ctx.app))
      .post('/auth/magic-link/code')
      .set('Cookie', txCookie)
      .send({ email: address, code })
      .expect(200);
    expect(signed.body).toMatchObject({ ok: true });
  });

  it('signs in with the emailed code and spends the link with it', async () => {
    const address = await verifiedUser('magic-code');
    const { token, code, txCookie } = await requestLink(address);
    if (!code) {
      throw new Error('The magic-link mail carries no code');
    }

    const signed = await request(http(ctx.app))
      .post('/auth/magic-link/code')
      .set('Cookie', txCookie)
      .send({ email: address, code })
      .expect(200);
    expect(signed.body).toMatchObject({ ok: true });

    const me = await request(http(ctx.app))
      .get('/me')
      .set('Cookie', cookieOf(signed))
      .expect(200);
    expect(me.body).toMatchObject({ email: address });

    // One mail signs in once, whichever of its two credentials was used.
    await request(http(ctx.app))
      .post('/auth/magic-link/consume')
      .set('Cookie', txCookie)
      .send({ token })
      .expect(401);
    await request(http(ctx.app))
      .post('/auth/magic-link/code')
      .set('Cookie', txCookie)
      .send({ email: address, code })
      .expect(401);
  });

  it('rejects an expired link and code', async () => {
    const address = await verifiedUser('magic-expired');
    const { token, code, txCookie } = await requestLink(address);
    if (!code) {
      throw new Error('The magic-link mail carries no code');
    }

    await ctx.dataSource.query(`
      UPDATE magic_links SET expires_at = now() - interval '1 hour';
      UPDATE magic_link_codes SET expires_at = now() - interval '1 hour';
    `);

    // Check the code first: a rejected link burns its row and deletes the code.
    await request(http(ctx.app))
      .post('/auth/magic-link/code')
      .set('Cookie', txCookie)
      .send({ email: address, code })
      .expect(401);
    await request(http(ctx.app))
      .post('/auth/magic-link/consume')
      .set('Cookie', txCookie)
      .send({ token })
      .expect(401);
  });

  it('sends the link alone once the address has too many pending codes', async () => {
    const address = await verifiedUser('magic-cooldown');
    const first = await requestLink(address);

    const second = await request(http(ctx.app))
      .post('/auth/magic-link')
      .send({ email: address })
      .expect(200);
    expect(second.body).toEqual({ ok: true });

    const mails = ctx.mailbox.filter({ to: address, mail: MagicLinkMail });
    expect(mails).toHaveLength(2);
    expect(mails[0]?.text).toMatch(/\b\d{6}\b/);
    expect(mails[1]?.text).not.toMatch(/\b\d{6}\b/);

    // The earlier link stays usable where it was asked for.
    await request(http(ctx.app))
      .post('/auth/magic-link/consume')
      .set('Cookie', first.txCookie)
      .send({ token: first.token })
      .expect(200);
  });

  it('locks a code after too many guesses', async () => {
    const address = await verifiedUser('magic-lockout');
    const { code, txCookie } = await requestLink(address);
    if (!code) {
      throw new Error('The magic-link mail carries no code');
    }
    const wrong = code === '000000' ? '111111' : '000000';

    for (let i = 0; i < 3; i += 1) {
      await request(http(ctx.app))
        .post('/auth/magic-link/code')
        .set('Cookie', txCookie)
        .send({ email: address, code: wrong })
        .expect(401);
    }

    // The right code no longer works once the guess budget is spent.
    await request(http(ctx.app))
      .post('/auth/magic-link/code')
      .set('Cookie', txCookie)
      .send({ email: address, code })
      .expect(401);
  });
});
