import { describe, expect, it } from 'vitest';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { StandardProfileNormalizer } from './profile-normalizer.js';

describe('StandardProfileNormalizer', () => {
  it('normalizes varied shapes', () => {
    const n = new StandardProfileNormalizer();
    const p = n.normalize(
      { id: '123', email: 'Foo@Bar.com', email_verified: true, name: 'Foo' },
      'google',
    );
    expect(p.sub).toBe('123');
    expect(p.email).toBe('foo@bar.com');
    expect(p.emailVerified).toBe(true);
    expect(p.provider).toBe('google');
    expect(p.displayName).toBe('Foo');
  });

  it('defaults emailVerified to false when missing', () => {
    const n = new StandardProfileNormalizer();
    const p = n.normalize({ sub: 'x', email: 'x@y.com' });
    expect(p.emailVerified).toBe(false);
  });

  it('rejects blank sub', () => {
    const n = new StandardProfileNormalizer();
    expect(() => n.normalize({ sub: '', email: 'x@y.com' })).toThrow(
      ValidationDomainError,
    );
  });
});
