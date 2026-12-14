import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { ApiKeyCreatedMail } from './api-key-created.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = {
  email: 'ada@example.com',
  keyId: '0123456789abcdef',
};

const copy = {
  en: ['A new API key was created for ada@example.com', 'revoke the key'],
  vi: ['Một khóa API mới vừa được tạo cho ada@example.com', 'thu hồi khóa'],
  pl: ['Utworzono nowy klucz API dla ada@example.com', 'unieważnij klucz'],
} as const;

describe('ApiKeyCreatedMail', () => {
  it('carries the account, the key id and the subject', () => {
    const content = new ApiKeyCreatedMail().render(notice);

    expect(content).toMatchObject({
      subject: 'A new API key was created',
      template: 'api-key-created',
      context: { email: notice.email, keyId: notice.keyId },
    });
  });

  it.each(Object.entries(copy))(
    'renders the %s notice with the key id and the advice',
    async (locale, [created, advice]) => {
      const content = new ApiKeyCreatedMail().render(notice);
      const { html, text } = await engine.render(
        content.template,
        content.context ?? {},
        { locale },
      );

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
    const content = new ApiKeyCreatedMail().render({
      email: notice.email,
      keyId: undefined,
    });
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
