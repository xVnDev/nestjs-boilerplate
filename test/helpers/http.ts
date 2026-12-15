import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { Response } from 'supertest';
import type { SentMail, SentMailQuery } from '@nestjs/mail';
import type { InMemoryMailTransport } from '@nestjs/mail';
import type { App } from 'supertest/types.js';

/** A fresh address per test, so the account rate-limit window never carries over. */
export const testEmail = (label: string): string =>
  `${label}-${randomUUID()}@example.com`;

/**
 * The cookie a response set, as a `Cookie` header value. Keeping cookies by
 * hand (not a supertest agent) lets a `Secure` cookie work over plain HTTP.
 */
export const cookieOf = (response: Response): string => {
  const cookies = response.get('Set-Cookie') ?? [];

  return (
    cookies
      .map((cookie) => cookie.split(';')[0] ?? '')
      .find((cookie) => cookie.length > 0 && !cookie.endsWith('=')) ?? ''
  );
};

/** Attaches a session cookie to a supertest request when one is present. */
export function withCookie<T extends request.Test>(req: T, cookie: string): T {
  return cookie ? (req.set('Cookie', cookie) as T) : req;
}

/** Attaches a bearer token to a supertest request. */
export function withBearer<T extends request.Test>(req: T, token: string): T {
  return req.set('Authorization', `Bearer ${token}`) as T;
}

/** Convenience wrapper around a supertest agent target. */
export const http = (app: { getHttpServer: () => App }): App =>
  app.getHttpServer();

/** Polls the in-memory mailbox: account mails are sent after the route answers. */
export async function waitForMail(
  mailbox: InMemoryMailTransport,
  query: SentMailQuery,
  timeoutMs = 5_000,
): Promise<SentMail> {
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const mail = mailbox.find(query);

    if (mail) {
      return mail;
    }

    await new Promise((resolve) => setTimeout(resolve, 25));
  }

  return mailbox.assertSent(query);
}
