import { describe, expect, it } from 'vitest';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { StandardProfile } from './standard-profile.js';

describe('StandardProfile', () => {
  it('lowercases email', () => {
    const p = new StandardProfile({
      sub: 'abc',
      email: 'Foo@Bar.com',
      emailVerified: true,
      provider: 'google',
      displayName: 'Foo',
    });
    expect(p.email).toBe('foo@bar.com');
    expect(p.sub).toBe('abc');
    expect(p.emailVerified).toBe(true);
    expect(p.provider).toBe('google');
    expect(p.displayName).toBe('Foo');
  });

  it('rejects blank sub', () => {
    expect(
      () =>
        new StandardProfile({
          sub: '   ',
          email: 'a@b.com',
          emailVerified: false,
          provider: 'google',
          displayName: 'x',
        }),
    ).toThrow(ValidationDomainError);
  });

  it('defaults emailVerified to false for non-true', () => {
    const p = new StandardProfile({
      sub: 'abc',
      email: 'a@b.com',
      emailVerified: false,
      provider: 'google',
      displayName: 'x',
    });
    expect(p.emailVerified).toBe(false);
  });
});
