import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import type { MailTemplateContent } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { AccountLockedMail } from './account-locked.mail.js';
import { ApiKeyCreatedMail } from './api-key-created.mail.js';
import { EmailChangedOldMail } from './email-changed-old.mail.js';
import { EmailChangedMail } from './email-changed.mail.js';
import { MagicLinkMail } from './magic-link.mail.js';
import { NewSignInMail } from './new-sign-in.mail.js';
import { PasswordChangedMail } from './password-changed.mail.js';
import { PasswordResetMail } from './password-reset.mail.js';
import { VerifyEmailMail } from './verify-email.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const locales = ['en', 'vi', 'pl'] as const;

const at = new Date('2026-01-02T03:04:05.000Z');
const expiresAt = new Date('2026-01-02T00:00:00.000Z');

/** One mail class and the data its snapshot renders. */
interface Case {
  name: string;
  render: (locale: string) => MailTemplateContent;
}

let i18n: I18nService;

const cases: Case[] = [
  {
    name: 'verify-email',
    render: (locale) =>
      new VerifyEmailMail(i18n).render(
        {
          userId: 'user',
          email: 'ada@example.com',
          url: 'https://app.test/verify-email?token=verify',
          expiresAt,
        },
        { locale, to: [] },
      ),
  },
  {
    name: 'password-reset',
    render: (locale) =>
      new PasswordResetMail(i18n).render(
        {
          userId: 'user',
          email: 'ada@example.com',
          url: 'https://app.test/reset-password?token=reset',
          expiresAt,
        },
        { locale, to: [] },
      ),
  },
  {
    name: 'magic-link',
    render: (locale) =>
      new MagicLinkMail(i18n).render(
        {
          email: 'ada@example.com',
          url: 'https://app.test/magic-link?token=magic',
          code: '123456',
          expiresAt,
        },
        { locale, to: [] },
      ),
  },
  {
    name: 'new-sign-in',
    render: (locale) =>
      new NewSignInMail(i18n).render(
        {
          email: 'ada@example.com',
          ip: '203.0.113.7',
          userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Firefox/128.0',
          at,
        },
        { locale, to: [] },
      ),
  },
  {
    name: 'password-changed',
    render: (locale) =>
      new PasswordChangedMail(i18n).render(
        { email: 'ada@example.com' },
        { locale, to: [] },
      ),
  },
  {
    name: 'email-changed',
    render: (locale) =>
      new EmailChangedMail(i18n).render(
        { email: 'new@example.com' },
        { locale, to: [] },
      ),
  },
  {
    name: 'email-changed-old',
    render: (locale) =>
      new EmailChangedOldMail(i18n).render(
        { email: 'old@example.com', newEmail: 'new@example.com' },
        { locale, to: [] },
      ),
  },
  {
    name: 'account-locked',
    render: (locale) =>
      new AccountLockedMail(i18n).render(
        { email: 'ada@example.com' },
        { locale, to: [] },
      ),
  },
  {
    name: 'api-key-created',
    render: (locale) =>
      new ApiKeyCreatedMail(i18n).render(
        { email: 'ada@example.com', keyId: '0123456789abcdef' },
        { locale, to: [] },
      ),
  },
];

beforeAll(async () => {
  i18n = await createMailI18n();
});

describe('mail snapshots', () => {
  for (const { name, render } of cases) {
    for (const locale of locales) {
      it(`renders ${name} in ${locale}`, async () => {
        const content = render(locale);
        const { html, text } = await engine.render(
          content.template,
          content.context ?? {},
          { locale },
        );

        expect({ html, text }).toMatchSnapshot();

        expect(html).not.toMatch(/<img\b/i);
        expect(html).not.toMatch(/url\(\s*['"]?https?:/i);
        expect(html).not.toMatch(/<link\b[^>]*href=["']https?:/i);
        expect(html).not.toMatch(/<iframe\b/i);
        expect(text).not.toMatch(/<[a-z][^>]*>/i);
      });
    }
  }
});
