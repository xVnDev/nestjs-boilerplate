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

  it('rejects missing/undefined sub', () => {
    expect(() => new StandardProfile(undefined as any)).toThrow(
      ValidationDomainError,
    );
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

  it('treats emailVerified "true" string as true', () => {
    const p = new StandardProfile({
      sub: 'abc',
      email: 'a@b.com',
      emailVerified: 'true' as any,
      provider: 'google',
      displayName: 'x',
    });
    expect(p.emailVerified).toBe(true);
  });

  it('allows empty email and normalises', () => {
    const p = new StandardProfile({
      sub: 'abc',
      email: '   ',
      emailVerified: false,
      provider: 'google',
      displayName: 'x',
    });
    expect(p.email).toBe('');
  });

  it('trims sub, provider and keeps displayName as-is', () => {
    const p = new StandardProfile({
      sub: '  abc  ',
      email: 'a@b.com',
      emailVerified: false,
      provider: '  google  ',
      displayName: 'Foo',
    });
    expect(p.sub).toBe('abc');
    expect(p.provider).toBe('google');
    expect(p.displayName).toBe('Foo');
  });

  it('handles missing optional fields gracefully', () => {
    const p = new StandardProfile({ sub: 'abc' } as any);
    expect(p.sub).toBe('abc');
    expect(p.email).toBe('');
    expect(p.emailVerified).toBe(false);
    expect(p.provider).toBe('');
    expect(p.displayName).toBe('');
  });

  it('coerces numeric and boolean fields to strings', () => {
    const p = new StandardProfile({
      sub: 123 as any,
      email: 456 as any,
      emailVerified: false,
      provider: 789 as any,
      displayName: true as any,
    });
    expect(p.sub).toBe('123');
    expect(p.email).toBe('456');
    expect(p.provider).toBe('789');
    expect(p.displayName).toBe('true');
  });

  it('rejects an object sub instead of stringifying it', () => {
    expect(
      () =>
        new StandardProfile({
          sub: {} as any,
          email: 'a@b.com',
          emailVerified: false,
          provider: 'google',
          displayName: 'x',
        }),
    ).toThrow(ValidationDomainError);
  });

  it('normalises object email, provider and displayName to empty strings', () => {
    const p = new StandardProfile({
      sub: 'abc',
      email: {} as any,
      emailVerified: false,
      provider: { id: 'google' } as any,
      displayName: { name: 'Foo' } as any,
    });
    expect(p.email).toBe('');
    expect(p.provider).toBe('');
    expect(p.displayName).toBe('');
  });

  it('constructs from a StandardProfile instance', () => {
    const original = new StandardProfile({
      sub: 'abc',
      email: 'a@b.com',
      emailVerified: true,
      provider: 'google',
      displayName: 'Foo',
    });
    const copy = new StandardProfile(original);
    expect(copy.sub).toBe('abc');
    expect(copy.email).toBe('a@b.com');
    expect(copy.equals(original)).toBe(true);
  });

  it('constructs from positional string arguments', () => {
    const p = new StandardProfile('sub-1', 'A@B.com', true, 'github', 'Name');
    expect(p.sub).toBe('sub-1');
    expect(p.email).toBe('a@b.com');
    expect(p.emailVerified).toBe(true);
    expect(p.provider).toBe('github');
    expect(p.displayName).toBe('Name');
  });

  it('toString returns sub', () => {
    const p = new StandardProfile({
      sub: 'abc',
      email: 'a@b.com',
      emailVerified: false,
      provider: 'g',
      displayName: 'x',
    });
    expect(p.toString()).toBe('abc');
  });

  it('equals returns true for same props', () => {
    const a = new StandardProfile({
      sub: 'abc',
      email: 'a@b.com',
      emailVerified: false,
      provider: 'g',
      displayName: 'x',
    });
    const b = new StandardProfile({
      sub: 'abc',
      email: 'a@b.com',
      emailVerified: false,
      provider: 'g',
      displayName: 'x',
    });
    expect(a.equals(b)).toBe(true);
    expect(a.equals(a)).toBe(true);
  });

  it('equals returns false for different props or types', () => {
    const a = new StandardProfile({
      sub: 'abc',
      email: 'a@b.com',
      emailVerified: false,
      provider: 'g',
      displayName: 'x',
    });
    const b = new StandardProfile({
      sub: 'other',
      email: 'a@b.com',
      emailVerified: false,
      provider: 'g',
      displayName: 'x',
    });
    expect(a.equals(b)).toBe(false);
    expect(a.equals('abc' as any)).toBe(false);
    expect(a.equals(null)).toBe(false);
  });

  it('from static factory creates instance', () => {
    const p = StandardProfile.from({
      sub: 'abc',
      email: 'a@b.com',
      emailVerified: false,
      provider: 'g',
      displayName: 'x',
    });
    expect(p).toBeInstanceOf(StandardProfile);
    expect(p.sub).toBe('abc');
  });

  it('from static factory accepts existing instance', () => {
    const original = new StandardProfile({
      sub: 'abc',
      email: 'a@b.com',
      emailVerified: false,
      provider: 'g',
      displayName: 'x',
    });
    const p = StandardProfile.from(original);
    expect(p.sub).toBe('abc');
  });
});
