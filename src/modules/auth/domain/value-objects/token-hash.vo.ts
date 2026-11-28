/**
 * @file Token hash value object.
 *
 * Stores a salted hash of a (refresh) token. The raw token string must never
 * be persisted; only instances of this value object are.
 */

import { ValidationDomainError } from '../../../shared/domain/domain-error.js';
import { ValueObject } from '../../../shared/domain/value-object.base.js';

/**
 * Immutable value object wrapping a salted token hash.
 */
export class TokenHash extends ValueObject<{ value: string }> {
  public constructor(value: string) {
    const normalised = (value ?? '').trim();
    if (normalised.length === 0) {
      throw new ValidationDomainError('Token hash must not be empty');
    }
    super({ value: normalised });
    Object.freeze(this);
  }

  /** Returns the wrapped hash string. */
  public get value(): string {
    return this.getProps().value;
  }

  /** Returns the wrapped hash string. */
  public toString(): string {
    return this.value;
  }

  /** Structural equality. */
  public override equals(other: unknown): boolean {
    return super.equals(other);
  }

  /** Builds a TokenHash from an arbitrary hash string. */
  public static from(value: string): TokenHash {
    return new TokenHash(value);
  }
}

/** Backwards-compatible alias. */
export type TokenHashValueObject = TokenHash;
export { TokenHash as HashedToken };
