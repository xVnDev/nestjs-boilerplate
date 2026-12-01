/**
 * @file Unit tests for {@link MagicLinkToken} and {@link MagicLinkPurpose}.
 */

import { describe, expect, it } from 'vitest';
import { MagicLinkToken, MagicLinkPurpose } from './magic-link-token.vo.js';

describe('MagicLinkPurpose', () => {
  it('exposes the expected values', () => {
    expect(MagicLinkPurpose.Login).toBe('login');
    expect(MagicLinkPurpose.VerifyEmail).toBe('verify-email');
  });
});

describe('MagicLinkToken', () => {
  it('constructs with consumed default false', () => {
    const t = new MagicLinkToken('tok', 'subj', MagicLinkPurpose.Login, 1000);
    expect(t.token).toBe('tok');
    expect(t.subject).toBe('subj');
    expect(t.purpose).toBe(MagicLinkPurpose.Login);
    expect(t.expiresAt).toBe(1000);
    expect(t.consumed).toBe(false);
  });

  it('constructs with consumed true', () => {
    const t = new MagicLinkToken(
      'tok',
      'subj',
      MagicLinkPurpose.VerifyEmail,
      1000,
      true,
    );
    expect(t.consumed).toBe(true);
  });

  it('isExpired uses provided now', () => {
    const t = new MagicLinkToken('tok', 'subj', MagicLinkPurpose.Login, 1000);
    expect(t.isExpired(999)).toBe(false);
    expect(t.isExpired(1000)).toBe(false);
    expect(t.isExpired(1001)).toBe(true);
  });

  it('isExpired defaults to Date.now', () => {
    const past = new MagicLinkToken('tok', 'subj', MagicLinkPurpose.Login, 0);
    expect(past.isExpired()).toBe(true);
    const future = new MagicLinkToken(
      'tok',
      'subj',
      MagicLinkPurpose.Login,
      Date.now() + 1_000_000,
    );
    expect(future.isExpired()).toBe(false);
  });

  it('allows mutating consumed', () => {
    const t = new MagicLinkToken('tok', 'subj', MagicLinkPurpose.Login, 1000);
    t.consumed = true;
    expect(t.consumed).toBe(true);
  });
});
