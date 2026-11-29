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

  it('normalizes all supported raw fields and delegates normalizeProfile', () => {
    const n = new StandardProfileNormalizer();
    const raw = {
      sub: 'raw-sub',
      email: 'Raw@Example.com',
      emailVerified: 'true',
      displayName: 'Display',
      provider: ' GitHub ',
    };
    const normalized = n.normalize(raw, 'google');
    const delegated = n.normalizeProfile(raw, 'google');
    expect(normalized.sub).toBe('raw-sub');
    expect(normalized.email).toBe('raw@example.com');
    expect(normalized.emailVerified).toBe(true);
    expect(normalized.displayName).toBe('Display');
    expect(normalized.provider).toBe('github');
    expect(delegated).toEqual(normalized);
  });

  it('supports id, verified_email and name aliases', () => {
    const n = new StandardProfileNormalizer();
    const p = n.normalize(
      {
        id: 'alias-id',
        email: 'alias@example.com',
        verified_email: true,
        name: 'Alias',
      },
      'microsoft',
    );
    expect(p.sub).toBe('alias-id');
    expect(p.emailVerified).toBe(true);
    expect(p.displayName).toBe('Alias');
    expect(p.provider).toBe('microsoft');
  });

  it('rejects blank sub', () => {
    const n = new StandardProfileNormalizer();
    expect(() => n.normalize({ sub: '', email: 'x@y.com' })).toThrow(
      ValidationDomainError,
    );
  });

  it('evaluates fallbacks for missing fields', () => {
    const n = new StandardProfileNormalizer();
    expect(() => n.normalize({})).toThrow(ValidationDomainError);
  });
});
