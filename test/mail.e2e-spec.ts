import { I18nService } from '@nestjs/i18n';
import request from 'supertest';
import { VerifyEmailMail } from '../src/mail/mails/verify-email.mail.js';
import type { TestAppContext } from './helpers/app.factory.js';
import {
  closeTestApp,
  createTestApp,
  isDbE2eEnabled,
  resetTestState,
} from './helpers/app.factory.js';
import { DEFAULT_PASSWORD } from './helpers/auth.js';
import { http, testEmail, waitForMail } from './helpers/http.js';

const enabled = isDbE2eEnabled();

describe.skipIf(!enabled)('Account mail (e2e)', () => {
  let ctx: TestAppContext;
  let i18n: I18nService;

  beforeAll(async () => {
    ctx = await createTestApp();
    i18n = ctx.app.get(I18nService);
  });

  afterAll(async () => {
    await closeTestApp(ctx);
  });

  beforeEach(async () => {
    await resetTestState(ctx);
  });

  async function signUpWithLocale(locale: string): Promise<string> {
    const address = testEmail(`mail-${locale}`);

    await request(http(ctx.app))
      .post('/auth/sign-up')
      .set('x-lang', locale)
      .send({ email: address, password: DEFAULT_PASSWORD })
      .expect(201);

    return address;
  }

  it.each([
    ['vi', 'Xin chào'],
    ['pl', 'Cześć'],
  ])('renders the verification mail in %s', async (locale, greeting) => {
    const address = await signUpWithLocale(locale);
    const mail = await waitForMail(ctx.mailbox, {
      to: address,
      mail: VerifyEmailMail,
    });

    expect(mail.locale).toBe(locale);
    expect(mail.subject).toBe(i18n.t('mail.verifyEmail.subject', { locale }));
    expect(mail.text).toContain(greeting);
    expect(mail.html).toContain(`lang="${locale}"`);
  });

  it('states the link expiry in both the text and HTML parts', async () => {
    const address = await signUpWithLocale('en');
    const mail = await waitForMail(ctx.mailbox, {
      to: address,
      mail: VerifyEmailMail,
    });
    const text = mail.text ?? '';
    const expiry = text.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z/);

    expect(expiry).not.toBeNull();
    expect(mail.html).toContain(expiry?.[0]);
    expect(mail.text).toContain('expires at');
  });

  it('carries a plaintext alternative and no tracking pixel', async () => {
    const address = await signUpWithLocale('en');
    const mail = await waitForMail(ctx.mailbox, {
      to: address,
      mail: VerifyEmailMail,
    });

    expect(mail.text).toBeTypeOf('string');
    expect(mail.text).not.toBe('');
    expect(mail.text).not.toContain('<');
    expect(mail.text).toContain(mail.link('/verify-email').toString());
    expect(mail.html).not.toMatch(/<img\b/i);
    expect(mail.html).not.toContain('cid:');
    expect(
      mail.attachments.filter((part) => part.disposition === 'inline'),
    ).toEqual([]);
  });
});
