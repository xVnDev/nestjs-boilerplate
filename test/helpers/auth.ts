import request from 'supertest';
import type { TokenPair } from '@nestjs/authentication';
import type { User } from '../../src/modules/users/users.types.js';
import { cookieOf, http, waitForMail } from './http.js';
import type { TestAppContext } from './app.factory.js';
import { VerifyEmailMail } from '../../src/mail/mails/verify-email.mail.js';
import { PasswordResetMail } from '../../src/mail/mails/password-reset.mail.js';

export const DEFAULT_PASSWORD = 'correct horse battery staple';
export const NEW_PASSWORD = 'another correct horse battery';

export interface SignedUpUser {
  user: User;
  cookie: string;
  password: string;
}

export async function signUp(
  context: TestAppContext,
  address: string,
  password = DEFAULT_PASSWORD,
): Promise<SignedUpUser> {
  const response = await request(http(context.app))
    .post('/auth/sign-up')
    .send({ email: address, password })
    .expect(201);

  return {
    user: response.body.user as User,
    cookie: cookieOf(response),
    password,
  };
}

export async function signIn(
  context: TestAppContext,
  address: string,
  password = DEFAULT_PASSWORD,
): Promise<SignedUpUser> {
  const response = await request(http(context.app))
    .post('/auth/sign-in')
    .send({ email: address, password })
    .expect(200);

  return {
    user: response.body.user as User,
    cookie: cookieOf(response),
    password,
  };
}

export async function issueTokens(
  context: TestAppContext,
  address: string,
  password = DEFAULT_PASSWORD,
): Promise<TokenPair> {
  const response = await request(http(context.app))
    .post('/auth/token')
    .send({ email: address, password })
    .expect(200);

  return response.body as TokenPair;
}

export async function verificationToken(
  context: TestAppContext,
  address: string,
): Promise<string> {
  const mail = context.mailbox.assertSent({
    to: address,
    mail: VerifyEmailMail,
  });
  const token = mail.link('/verify-email').searchParams.get('token');
  if (!token) throw new Error('The verification mail carries no token');
  return token;
}

export async function waitForPasswordResetToken(
  context: TestAppContext,
  address: string,
): Promise<string> {
  const mail = await waitForMail(context.mailbox, {
    to: address,
    mail: PasswordResetMail,
  });
  const token = mail.link('/reset-password').searchParams.get('token');
  if (!token) throw new Error('The password reset mail carries no token');
  return token;
}

/** Grants roles directly in DB (staff/admin) for authorization tests. */
export async function grantRoles(
  context: TestAppContext,
  userId: string,
  roles: string[],
): Promise<void> {
  await context.dataSource.query(
    `UPDATE "users" SET "roles" = $2, "updated_at" = now() WHERE "id" = $1`,
    [userId, roles],
  );
}
