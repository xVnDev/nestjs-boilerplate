import { EmailChangedOldMail } from './email-changed-old.mail.js';

describe('EmailChangedOldMail', () => {
  it('names the old address and the new one', () => {
    const content = new EmailChangedOldMail().render({
      email: 'ada@example.com',
      newEmail: 'new@example.com',
    });

    expect(content.subject).toBe('Your email address changed');
    expect(content.text).toContain(
      'The account that used ada@example.com now signs in with new@example.com',
    );
    expect(content.text).toContain(
      'This address no longer reaches the account',
    );
    expect(content.text).toContain('contact support now');
  });
});
