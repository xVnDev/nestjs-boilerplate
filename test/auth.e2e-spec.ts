import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { INestApplication } from '@nestjs/common';
import { PasswordHasher, type TokenPair } from '@nestjs/authentication';
import {
  InMemoryMailTransport,
  MailTransport,
  type SentMail,
  type SentMailQuery,
} from '@nestjs/mail';
import { Test } from '@nestjs/testing';
import { createCache, type Cache } from 'cache-manager';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types.js';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { isTypeormEnabled } from '../src/config/index.js';
import { PasswordResetMail } from '../src/mail/mails/password-reset.mail.js';
import { VerifyEmailMail } from '../src/mail/mails/verify-email.mail.js';
import type { User } from '../src/modules/users/users.types.js';

const PASSWORD = 'correct horse battery staple';
const NEW_PASSWORD = 'another correct horse battery';

/**
 * The suite needs PostgreSQL for the session, refresh-token and emailed-token
 * stores, and the secret the access tokens are signed with. Without both it
 * skips, so `npm run test:e2e` still passes on a machine with neither.
 */
const enabled =
  isTypeormEnabled() && (process.env.JWT_SECRET ?? '').length >= 32;

/** A fresh address per test, so the account rate-limit window never carries over. */
const email = (label: string): string => `${label}-${randomUUID()}@example.com`;

/**
 * The cookie a response set, as a `Cookie` header value. The suite keeps the
 * cookies by hand instead of using a supertest agent, so a `Secure` cookie
 * (the default) works over plain HTTP too.
 */
const cookieOf = (response: request.Response): string => {
  const cookies = response.get('Set-Cookie') ?? [];

  return (
    cookies
      .map((cookie) => cookie.split(';')[0] ?? '')
      .find((cookie) => cookie.length > 0 && !cookie.endsWith('=')) ?? ''
  );
};

describe.skipIf(!enabled)('Authentication and authorization (e2e)', () => {
  let app: INestApplication<App>;
  let mailbox: InMemoryMailTransport;
  let dataSource: DataSource;

  const http = () => app.getHttpServer();

  const signUp = async (
    address: string,
  ): Promise<{ user: User; cookie: string }> => {
    const response = await request(http())
      .post('/auth/sign-up')
      .send({ email: address, password: PASSWORD })
      .expect(201);

    return { user: response.body.user as User, cookie: cookieOf(response) };
  };

  const signIn = async (
    address: string,
    password = PASSWORD,
  ): Promise<{ user: User; cookie: string }> => {
    const response = await request(http())
      .post('/auth/sign-in')
      .send({ email: address, password })
      .expect(200);

    return { user: response.body.user as User, cookie: cookieOf(response) };
  };

  const issueTokens = async (address: string): Promise<TokenPair> => {
    const response = await request(http())
      .post('/auth/token')
      .send({ email: address, password: PASSWORD })
      .expect(200);

    return response.body as TokenPair;
  };

  /** Polls the mailbox: a password reset is sent after the route answers. */
  const waitForMail = async (query: SentMailQuery): Promise<SentMail> => {
    const deadline = Date.now() + 5_000;

    while (Date.now() < deadline) {
      const mail = mailbox.find(query);

      if (mail) {
        return mail;
      }

      await new Promise((resolve) => setTimeout(resolve, 25));
    }

    return mailbox.assertSent(query);
  };

  const verificationToken = (address: string): string => {
    const mail = mailbox.assertSent({ to: address, mail: VerifyEmailMail });
    const token = mail.link('/verify-email').searchParams.get('token');

    if (!token) {
      throw new Error('The verification mail carries no token');
    }

    return token;
  };

  beforeAll(async () => {
    mailbox = new InMemoryMailTransport();

    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(MailTransport)
      .useValue(mailbox)
      // The default scrypt cost is for production; a test can be cheaper.
      .overrideProvider(PasswordHasher)
      .useValue(new PasswordHasher({ logN: 10 }))
      // A cache of its own: `.env` may point the app's cache at a Redis that
      // this machine does not run, and the account flows read it.
      .overrideProvider(CACHE_MANAGER)
      .useValue(createCache())
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    await dataSource.query(`TRUNCATE TABLE "users" CASCADE`);
    mailbox.clear();
    // Per-route budgets (sign-up is 10 an hour, for instance) live in the
    // cache and would otherwise accumulate across the tests of one run.
    await app.get<Cache>(CACHE_MANAGER).clear();
  });

  describe('sign-up and email verification', () => {
    it('creates the account, mails a link, and verifies the address once', async () => {
      const address = email('verify');
      const { user, cookie } = await signUp(address);

      expect(user).toMatchObject({
        email: address,
        emailVerified: false,
        roles: ['customer'],
      });

      const token = verificationToken(address);

      // The cooldown from the sign-up mail is still running.
      const resend = await request(http())
        .post('/auth/email/verification')
        .set('Cookie', cookie)
        .expect(202);

      expect(resend.body).toEqual({ sent: false });
      expect(
        mailbox.filter({ to: address, mail: VerifyEmailMail }),
      ).toHaveLength(1);

      await request(http())
        .post('/auth/email/verify')
        .send({ token })
        .expect(204);

      const me = await request(http())
        .get('/me')
        .set('Cookie', cookie)
        .expect(200);

      expect(me.body).toMatchObject({ email: address, emailVerified: true });

      await request(http())
        .post('/auth/email/verify')
        .send({ token })
        .expect(400);
    });

    it('refuses an address that already has an account', async () => {
      const address = email('duplicate');
      await signUp(address);

      await request(http())
        .post('/auth/sign-up')
        .send({ email: address, password: PASSWORD })
        .expect(409);
    });

    it('rejects a body that does not match the schema', async () => {
      await request(http())
        .post('/auth/sign-up')
        .send({ email: 'not-an-address', password: 'short' })
        .expect(400);

      await request(http()).post('/auth/password/reset').send({}).expect(400);
    });
  });

  describe('browser sessions', () => {
    it('signs in, lists the sessions, revokes one, and signs out', async () => {
      const address = email('sessions');
      const { cookie: first } = await signUp(address);
      const { cookie: second } = await signIn(address);

      const listed = await request(http())
        .get('/auth/sessions')
        .set('Cookie', first)
        .expect(200);

      expect(listed.body.sessions).toHaveLength(2);
      const current = listed.body.sessions.find(
        (session: { current: boolean }) => session.current,
      );
      const other = listed.body.sessions.find(
        (session: { current: boolean }) => !session.current,
      );
      expect(current).toBeDefined();
      expect(other).toBeDefined();
      // The session knows the client it was created from, for the "your
      // sessions" page: the address at least, and the user agent when sent.
      expect(current.metadata).toEqual(
        expect.objectContaining({ ip: expect.any(String) }),
      );

      await request(http()).get('/me').set('Cookie', second).expect(200);

      await request(http())
        .delete(`/auth/sessions/${other.id}`)
        .set('Cookie', first)
        .expect(204);

      await request(http()).get('/me').set('Cookie', second).expect(401);

      await request(http())
        .delete(`/auth/sessions/${randomUUID()}`)
        .set('Cookie', first)
        .expect(404);

      const stranger = await signUp(email('stranger'));
      const strangerSessions = await request(http())
        .get('/auth/sessions')
        .set('Cookie', stranger.cookie)
        .expect(200);

      await request(http())
        .delete(`/auth/sessions/${strangerSessions.body.sessions[0].id}`)
        .set('Cookie', first)
        .expect(404);

      await request(http())
        .post('/auth/sign-out')
        .set('Cookie', first)
        .expect(204);

      await request(http()).get('/me').set('Cookie', first).expect(401);
      await request(http()).post('/auth/sign-out').expect(204);
    });

    it('answers 401 without a credential', async () => {
      await request(http()).get('/me').expect(401);
      await request(http()).get('/users').expect(401);
      await request(http()).get('/auth/sessions').expect(401);
    });
  });

  describe('token clients', () => {
    it('issues a pair, refreshes it once, and revokes a family', async () => {
      const address = email('tokens');
      await signUp(address);

      const first = await issueTokens(address);
      expect(typeof first.accessToken).toBe('string');
      expect(typeof first.refreshToken).toBe('string');

      const me = await request(http())
        .get('/me')
        .set('Authorization', `Bearer ${first.accessToken}`)
        .expect(200);
      expect(me.body).toMatchObject({ email: address });

      // A bearer request has no session of its own.
      const sessions = await request(http())
        .get('/auth/sessions')
        .set('Authorization', `Bearer ${first.accessToken}`)
        .expect(200);
      expect(
        sessions.body.sessions.every(
          (session: { current: boolean }) => !session.current,
        ),
      ).toBe(true);

      const refreshed = await request(http())
        .post('/auth/token/refresh')
        .send({ refreshToken: first.refreshToken })
        .expect(200);
      const second = refreshed.body as TokenPair;

      await request(http())
        .get('/me')
        .set('Authorization', `Bearer ${second.accessToken}`)
        .expect(200);

      // Spending a refresh token twice revokes the whole family, including the
      // token the first refresh returned.
      await request(http())
        .post('/auth/token/refresh')
        .send({ refreshToken: first.refreshToken })
        .expect(401);
      await request(http())
        .post('/auth/token/refresh')
        .send({ refreshToken: second.refreshToken })
        .expect(401);

      const revoked = await issueTokens(address);
      await request(http())
        .post('/auth/token/revoke')
        .send({ refreshToken: revoked.refreshToken })
        .expect(204);
      await request(http())
        .post('/auth/token/refresh')
        .send({ refreshToken: revoked.refreshToken })
        .expect(401);
    });

    it('answers 401 for a wrong password or an unknown address', async () => {
      const address = email('credentials');
      await signUp(address);

      await request(http())
        .post('/auth/sign-in')
        .send({ email: address, password: 'the wrong password' })
        .expect(401);

      await request(http())
        .post('/auth/token')
        .send({ email: email('unknown'), password: PASSWORD })
        .expect(401);
    });

    it('answers 429 once the account has spent its sign-in attempts', async () => {
      const address = email('throttle');

      // The fifth failure locks the account; the four before it still 401.
      for (let attempt = 0; attempt < 4; attempt += 1) {
        await request(http())
          .post('/auth/token')
          .send({ email: address, password: 'the wrong password' })
          .expect(401);
      }
      await request(http())
        .post('/auth/token')
        .send({ email: address, password: 'the wrong password' })
        .expect(429);

      // Even the right password is refused while the account is locked out.
      const response = await request(http())
        .post('/auth/token')
        .send({ email: address, password: PASSWORD })
        .expect(429);

      expect(response.headers['retry-after-account']).toBeDefined();
    });
  });

  describe('password reset', () => {
    it('mails a link, sets the new password, and ends the old sessions', async () => {
      const address = email('reset');
      const { cookie } = await signUp(address);
      const first = await issueTokens(address);

      await request(http())
        .post('/auth/password/forgot')
        .send({ email: address })
        .expect(202);

      const mail = await waitForMail({
        to: address,
        mail: PasswordResetMail,
      });
      const token = mail.link('/reset-password').searchParams.get('token');

      if (!token) {
        throw new Error('The reset mail carries no token');
      }

      await request(http())
        .post('/auth/password/reset')
        .send({ token, password: NEW_PASSWORD })
        .expect(204);

      await request(http())
        .post('/auth/sign-in')
        .send({ email: address, password: PASSWORD })
        .expect(401);

      await signIn(address, NEW_PASSWORD);

      // The reset ends the account's sessions and refresh tokens.
      await request(http()).get('/me').set('Cookie', cookie).expect(401);
      await request(http())
        .post('/auth/token/refresh')
        .send({ refreshToken: first.refreshToken })
        .expect(401);

      // A reset link works once, and an unknown one is refused the same way.
      await request(http())
        .post('/auth/password/reset')
        .send({ token, password: NEW_PASSWORD })
        .expect(400);
      await request(http())
        .post('/auth/password/reset')
        .send({ token: 'not-a-token', password: NEW_PASSWORD })
        .expect(400);
    });
  });

  describe('API keys', () => {
    it('lets a browser session manage the keys, and refuses a key itself', async () => {
      const { cookie } = await signUp(email('api-keys'));
      const stranger = await signUp(email('api-keys-other'));

      const created = await request(http())
        .post('/auth/api-keys')
        .set('Cookie', cookie)
        .expect(201);
      expect(created.body).toMatchObject({
        id: expect.any(String),
        key: expect.stringMatching(/^cat_/),
        name: null,
        scopes: ['read', 'write'],
        createdAt: expect.any(String),
        expiresAt: expect.any(String),
        lastUsedAt: null,
        revokedAt: null,
      });
      expect(
        new Date(created.body.expiresAt).getTime() -
          new Date(created.body.createdAt).getTime(),
      ).toBe(90 * 24 * 60 * 60 * 1000);

      // The key works as a bearer token, but managing keys needs a session.
      await request(http())
        .get('/me')
        .set('Authorization', `Bearer ${created.body.key}`)
        .expect(200);
      await request(http())
        .get('/auth/api-keys')
        .set('Authorization', `Bearer ${created.body.key}`)
        .expect(401);

      const listed = await request(http())
        .get('/auth/api-keys')
        .set('Cookie', cookie)
        .expect(200);
      expect(listed.body.map((key: { id: string }) => key.id)).toEqual([
        created.body.id,
      ]);

      // Another account's key is a 404, not a 403 that confirms it exists.
      await request(http())
        .delete(`/auth/api-keys/${created.body.id}`)
        .set('Cookie', stranger.cookie)
        .expect(404);

      await request(http())
        .delete(`/auth/api-keys/${created.body.id}`)
        .set('Cookie', cookie)
        .expect(204);

      // Revoking is soft: the row stays in the list, carrying its revoke time,
      // and the key stops authenticating from the next request on.
      const afterRevoke = await request(http())
        .get('/auth/api-keys')
        .set('Cookie', cookie)
        .expect(200);
      expect(afterRevoke.body).toEqual([
        expect.objectContaining({
          id: created.body.id,
          revokedAt: expect.any(String),
        }),
      ]);
      await request(http())
        .get('/me')
        .set('Authorization', `Bearer ${created.body.key}`)
        .expect(401);

      await request(http()).get('/auth/api-keys').expect(401);
    });
  });

  describe('authorization', () => {
    it('keeps a customer out, and lets an admin through', async () => {
      const customerAddress = email('customer');
      const otherAddress = email('other');
      const { user: customer, cookie } = await signUp(customerAddress);
      const { user: other, cookie: otherCookie } = await signUp(otherAddress);

      await request(http()).get('/users').set('Cookie', cookie).expect(403);
      await request(http())
        .get(`/users/${customer.id}`)
        .set('Cookie', cookie)
        .expect(200);
      await request(http())
        .get(`/users/${other.id}`)
        .set('Cookie', cookie)
        .expect(403);
      await request(http())
        .patch(`/users/${customer.id}/roles`)
        .set('Cookie', cookie)
        .send({ roles: ['admin'] })
        .expect(403);

      await dataSource.query(
        `UPDATE "users" SET roles = ARRAY['admin'] WHERE id = $1`,
        [customer.id],
      );

      const listed = await request(http())
        .get('/users')
        .set('Cookie', cookie)
        .expect(200);
      expect(listed.body.users.map((user: User) => user.id)).toEqual(
        expect.arrayContaining([customer.id, other.id]),
      );

      const me = await request(http())
        .get('/me')
        .set('Cookie', cookie)
        .expect(200);
      expect(me.body.roles).toEqual(['admin']);

      await request(http())
        .get(`/users/${other.id}`)
        .set('Cookie', cookie)
        .expect(200);

      const promoted = await request(http())
        .patch(`/users/${other.id}/roles`)
        .set('Cookie', cookie)
        .send({ roles: ['staff'] })
        .expect(200);
      expect(promoted.body.roles).toEqual(['staff']);

      await request(http())
        .patch(`/users/${randomUUID()}/roles`)
        .set('Cookie', cookie)
        .send({ roles: ['staff'] })
        .expect(404);

      // Staff read the listing and any account, but do not change roles.
      await request(http())
        .get('/users')
        .set('Cookie', otherCookie)
        .expect(200);
      await request(http())
        .get(`/users/${customer.id}`)
        .set('Cookie', otherCookie)
        .expect(200);
      await request(http())
        .patch(`/users/${customer.id}/roles`)
        .set('Cookie', otherCookie)
        .send({ roles: ['customer'] })
        .expect(403);
    });
  });
});
