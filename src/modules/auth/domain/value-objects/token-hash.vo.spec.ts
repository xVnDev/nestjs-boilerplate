import { describe, expect, it } from 'vitest';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';
import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { TokenHash } from './token-hash.vo.js';

describe('TokenHash', () => {
  it('wraps a non-empty hash', () => {
    const faker = createSeededFaker(1);
    const hash = faker.string.alphanumeric(32);
    const vo = new TokenHash(hash);
    expect(vo.value).toBe(hash);
    expect(vo.toString()).toBe(hash);
  });

  it('trims the wrapped value', () => {
    const vo = new TokenHash('  abc  ');
    expect(vo.value).toBe('abc');
  });

  it('rejects an empty hash', () => {
    expect(() => new TokenHash('')).toThrow(ValidationDomainError);
    expect(() => new TokenHash('   ')).toThrow(ValidationDomainError);
  });

  it('supports from() and equality', () => {
    const a = TokenHash.from('hash-1');
    const b = TokenHash.from('hash-1');
    const c = TokenHash.from('hash-2');
    expect(a.equals(b)).toBe(true);
    expect(a.equals(c)).toBe(false);
  });
});
