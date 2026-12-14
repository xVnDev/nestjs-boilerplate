import { join } from 'node:path';
import type { I18nService } from '@nestjs/i18n';
import { FileTemplateEngine } from '@nestjs/mail';
import { createMailI18n } from '../../../test/helpers/mail-i18n.js';
import { ApiKeyCreatedMail } from './api-key-created.mail.js';
import type { ApiKeyCreatedNotice } from './api-key-created.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = {
  email: 'ada@example.com',
  keyId: '0123456789abcdef',
};

const copy = {
  en: [
    'A new API key was created',
    'A new API key was created for ada@example.com',
    'revoke the key',
  ],
  vi: [
    'Đã tạo khóa API mới',
    'Một khóa API mới vừa được tạo cho ada@example.com',
    'thu hồi khóa',
  ],
  pl: [
    'Utworzono nowy klucz API',
    'Utworzono nowy klucz API dla ada@example.com',
    'unieważnij klucz',
  ],
} as const;

let i18n: I18nService;

beforeAll(async () => {
  i18n = await createMailI18n();
});

const render = (locale: string, data: ApiKeyCreatedNotice = notice) =>
  new ApiKeyCreatedMail(i18n).render(data, { locale, to: [] });

describe('ApiKeyCreatedMail', () => {
  it('carries the account, the key id and the subject', () => {
    const content = render('en');

    expect(content).toMatchObject({
      subject: 'A new API key was created',
      template: 'api-key-created',
      context: {
        email: notice.email,
        keyId: notice.keyId,
        preheader: 'A new API key was created',
      },
    });
  });

  it.each(Object.entries(copy))(
    'translates the %s notice with the key id and the advice',
    async (locale, [subject, created, advice]) => {
      const content = render(locale);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

      expect(content.subject).toBe(subject);
      expect(content.context).toMatchObject({ preheader: subject });
      expect(html).toContain(created);
      expect(html).toContain(notice.keyId);
      expect(html).toContain(advice);
      expect(text).toContain(created);
      expect(text).toContain(notice.keyId);
      expect(text).toContain(advice);
      expect(text).not.toContain('<');
    },
  );

  it('omits the key line when the event carries no key id', async () => {
    const content = render('en', { email: notice.email });
    const { html, text } = await engine.render(
      content.template,
      content.context ?? {},
      { locale: 'en' },
    );

    expect(html).not.toContain('Key id:');
    expect(text).not.toContain('Key id:');
    expect(html).toContain('A new API key was created for ada@example.com');
  });
});
