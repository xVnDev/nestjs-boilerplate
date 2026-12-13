import { EmailChangedMail } from './email-changed.mail.js';

describe('EmailChangedMail', () => {
  it('names the new address', () => {
    const content = new EmailChangedMail().render({
      email: 'new@example.com',
    });

    expect(content.subject).toBe('Your email address changed');
    expect(content.text).toContain('just changed to new@example.com');
    expect(content.text).toContain('Sign in with the new address');
    expect(content.text).toContain('contact support');
  });
});
