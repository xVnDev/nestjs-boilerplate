import { AccountLockedMail } from './account-locked.mail.js';

describe('AccountLockedMail', () => {
  it('names the account and the paused client', () => {
    const content = new AccountLockedMail().render({
      email: 'ada@example.com',
    });

    expect(content.subject).toBe('Sign-in attempts to your account are paused');
    expect(content.text).toContain(
      'Too many sign-in attempts failed for ada@example.com',
    );
    expect(content.text).toContain('Change your password');
  });
});
