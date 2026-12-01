/**
 * @file Unit tests for {@link OtpChallenge} and {@link OtpPurpose}.
 */

import { describe, expect, it } from 'vitest';
import { OtpChallenge, OtpPurpose } from './otp-challenge.vo.js';

describe('OtpPurpose', () => {
  it('exposes the expected values', () => {
    expect(OtpPurpose.Login).toBe('login');
    expect(OtpPurpose.Registration).toBe('registration');
    expect(OtpPurpose.PasswordReset).toBe('password-reset');
    expect(OtpPurpose.Mfa).toBe('mfa');
  });
});

describe('OtpChallenge', () => {
  it('constructs with defaults', () => {
    const c = new OtpChallenge('subj', OtpPurpose.Login, 'hash', 1000);
    expect(c.subjectHash).toBe('subj');
    expect(c.purpose).toBe(OtpPurpose.Login);
    expect(c.codeHash).toBe('hash');
    expect(c.expiresAt).toBe(1000);
    expect(c.maxAttempts).toBe(5);
    expect(c.attempts).toBe(0);
  });

  it('constructs with a custom maxAttempts', () => {
    const c = new OtpChallenge('subj', OtpPurpose.Mfa, 'hash', 1000, 3);
    expect(c.maxAttempts).toBe(3);
  });

  it('isExpired uses provided now', () => {
    const c = new OtpChallenge('subj', OtpPurpose.Login, 'hash', 1000);
    expect(c.isExpired(999)).toBe(false);
    expect(c.isExpired(1000)).toBe(false);
    expect(c.isExpired(1001)).toBe(true);
  });

  it('isExpired defaults to Date.now', () => {
    const past = new OtpChallenge('subj', OtpPurpose.Login, 'hash', 0);
    expect(past.isExpired()).toBe(true);
    const future = new OtpChallenge(
      'subj',
      OtpPurpose.Login,
      'hash',
      Date.now() + 1_000_000,
    );
    expect(future.isExpired()).toBe(false);
  });

  it('canAttempt reflects attempts vs maxAttempts', () => {
    const c = new OtpChallenge('subj', OtpPurpose.Login, 'hash', 1000, 2);
    expect(c.canAttempt()).toBe(true);
    c.recordAttempt();
    expect(c.canAttempt()).toBe(true);
    c.recordAttempt();
    expect(c.canAttempt()).toBe(false);
  });

  it('recordAttempt increments attempts', () => {
    const c = new OtpChallenge('subj', OtpPurpose.Login, 'hash', 1000);
    expect(c.attempts).toBe(0);
    c.recordAttempt();
    expect(c.attempts).toBe(1);
    c.recordAttempt();
    expect(c.attempts).toBe(2);
  });
});
