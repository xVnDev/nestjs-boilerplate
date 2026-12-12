import { MagicLinkMail } from './magic-link.mail.js';

const link = {
  email: 'ada@example.com',
  url: 'https://app.test/magic-link?token=abc',
  expiresAt: new Date('2026-01-02T00:00:00.000Z'),
};

describe('MagicLinkMail', () => {
  it('renders the link alone when no code was issued', () => {
    const content = new MagicLinkMail().render(link);

    expect(content.subject).toBe('Sign in to your account');
    expect(content.text).toContain(link.expiresAt.toISOString());
    expect(content.text).toContain(link.url);
    expect(content.text).not.toContain('Or enter this code');
    expect(content.html).toContain(`href="${link.url}"`);
    expect(content.html).not.toContain('Or enter this code');
  });

  it('renders the code alongside the link', () => {
    const content = new MagicLinkMail().render({ ...link, code: '123456' });

    expect(content.text).toContain('Or enter this code: 123456');
    expect(content.html).toContain('<strong>123456</strong>');
  });
});
