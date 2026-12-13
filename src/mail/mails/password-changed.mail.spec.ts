import { PasswordChangedMail } from './password-changed.mail.js';

describe('PasswordChangedMail', () => {
  it('names the account whose password changed', () => {
    const content = new PasswordChangedMail().render({
      email: 'ada@example.com',
    });

    expect(content.subject).toBe('Your password changed');
    expect(content.text).toContain(
      'The password of ada@example.com just changed',
    );
    expect(content.text).toContain('every other session was signed out');
    expect(content.text).toContain('reset your password now');
  });
});
