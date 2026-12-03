/**
 * @file Token registry spec.
 */
import { describe, expect, it } from 'vitest';
import {
  CACHE_PORT,
  CLOCK,
  ENCRYPTION_SERVICE,
  ID_GENERATOR,
  MAIL,
  MAIL_STATUS_STORE,
  PASSWORD_HASHER,
  RATE_LIMIT_STORE,
  REPOSITORY_PORT,
  QUEUE,
  RESILIENCE_EXECUTOR,
  TOKEN_ISSUER,
  type PortToken,
} from './tokens.js';

describe('port tokens', () => {
  it('exports exactly 12 unique symbols', () => {
    const tokens = [
      PASSWORD_HASHER,
      TOKEN_ISSUER,
      ENCRYPTION_SERVICE,
      ID_GENERATOR,
      CLOCK,
      CACHE_PORT,
      QUEUE,
      MAIL,
      MAIL_STATUS_STORE,
      REPOSITORY_PORT,
      RATE_LIMIT_STORE,
      RESILIENCE_EXECUTOR,
    ];
    expect(tokens).toHaveLength(12);
    expect(new Set(tokens).size).toBe(12);
    for (const token of tokens) {
      expect(typeof token).toBe('symbol');
    }
  });

  it('uses Symbol.for descriptions', () => {
    expect(Symbol.keyFor(PASSWORD_HASHER)).toBe('PASSWORD_HASHER');
    expect(Symbol.keyFor(TOKEN_ISSUER)).toBe('TOKEN_ISSUER');
    expect(Symbol.keyFor(ENCRYPTION_SERVICE)).toBe('ENCRYPTION_SERVICE');
    expect(Symbol.keyFor(ID_GENERATOR)).toBe('ID_GENERATOR');
    expect(Symbol.keyFor(CLOCK)).toBe('CLOCK');
    expect(Symbol.keyFor(CACHE_PORT)).toBe('CACHE_PORT');
    expect(Symbol.keyFor(QUEUE)).toBe('QUEUE');
    expect(Symbol.keyFor(MAIL)).toBe('MAIL');
    expect(Symbol.keyFor(MAIL_STATUS_STORE)).toBe('MAIL_STATUS_STORE');
    expect(Symbol.keyFor(REPOSITORY_PORT)).toBe('REPOSITORY_PORT');
    expect(Symbol.keyFor(RATE_LIMIT_STORE)).toBe('RATE_LIMIT_STORE');
    expect(Symbol.keyFor(RESILIENCE_EXECUTOR)).toBe('RESILIENCE_EXECUTOR');
  });

  it('PortToken is invariant in its type parameter', () => {
    // @ts-expect-error - incompatible port types must not be assignable
    const _incompatible: PortToken<{ a: number }> =
      null as unknown as PortToken<{ b: string }>;
    void _incompatible;
  });
});
