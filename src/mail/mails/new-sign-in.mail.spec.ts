import { join } from 'node:path';
import { FileTemplateEngine } from '@nestjs/mail';
import { NewSignInMail } from './new-sign-in.mail.js';

const engine = new FileTemplateEngine({
  dir: join(import.meta.dirname, '..', 'templates'),
  layout: 'layout',
});

const notice = {
  email: 'ada@example.com',
  ip: '203.0.113.7',
  userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Firefox/128.0',
  at: new Date('2026-01-02T03:04:05.000Z'),
};

describe('NewSignInMail', () => {
  it('renders the client details into the shared layout', async () => {
    const content = new NewSignInMail().render(notice);

    expect(content).toMatchObject({
      subject: 'New sign-in to your account',
      template: 'new-sign-in',
      context: {
        ip: notice.ip,
        userAgent: notice.userAgent,
        at: '2026-01-02T03:04:05.000Z',
      },
    });

    const { html } = await engine.render(
      content.template,
      content.context ?? {},
      { locale: undefined },
    );

    expect(html).toContain('A new client just signed in');
    expect(html).toContain(notice.ip);
    expect(html).toContain(notice.userAgent);
    expect(html).toContain('2026-01-02T03:04:05.000Z');
    expect(html).toContain('<title>nestjs-boilerplate</title>');
  });

  it('marks a missing address or user agent as unknown', () => {
    const content = new NewSignInMail().render({
      ...notice,
      ip: null,
      userAgent: null,
    });

    expect(content.context).toEqual({
      ip: 'unknown',
      userAgent: 'unknown',
      at: '2026-01-02T03:04:05.000Z',
    });
  });
});
