/**
 * @file Credential verifier with timing-defence path.
 */

import type { PasswordHasher } from '../../shared/ports/password-hasher.port.js';

/** Public Argon2id test vector used as the dummy verification target. */
export const DEFAULT_DUMMY_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$18d+6G/MKcCsTCgUue0CuA$QwbXOqm/JZf5QtGjBIcM7vHAhyG8FryoqNXuno79ul4';

export interface CredentialVerifierDeps {
  hasher: PasswordHasher;
  dummyHash?: string;
}

/**
 * Verifies credentials while performing comparable work for unknown users.
 */
export class CredentialVerifier {
  private readonly hasher: PasswordHasher;
  private readonly dummyHash: string;

  public constructor(
    hasherOrDeps: PasswordHasher | CredentialVerifierDeps,
    dummyHash?: string,
  ) {
    if (
      hasherOrDeps &&
      typeof (hasherOrDeps as PasswordHasher).verify === 'function'
    ) {
      this.hasher = hasherOrDeps as PasswordHasher;
      this.dummyHash =
        typeof dummyHash === 'string' && dummyHash.length > 0
          ? dummyHash
          : DEFAULT_DUMMY_HASH;
    } else {
      const deps = hasherOrDeps as CredentialVerifierDeps;
      this.hasher = deps.hasher;
      this.dummyHash =
        typeof deps.dummyHash === 'string' && deps.dummyHash.length > 0
          ? deps.dummyHash
          : (dummyHash ?? DEFAULT_DUMMY_HASH);
    }
  }

  public async verify(
    candidate: string,
    storedHash: string | null | undefined,
  ): Promise<boolean> {
    try {
      if (storedHash) {
        return await this.hasher.verify(candidate, storedHash);
      }
      await this.hasher.verify(candidate, this.dummyHash);
      return false;
    } catch {
      return false;
    }
  }
}