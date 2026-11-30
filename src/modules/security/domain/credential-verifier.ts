/**
 * @file Credential verifier with timing-defence path.
 */

/** Narrow password verification capability used by the domain. */
export interface PasswordVerifier {
  verify(plain: string, digest: string): Promise<boolean>;
}

/** Public Argon2id test vector used as the dummy verification target. */
export const DEFAULT_DUMMY_HASH =
  '$argon2id$v=19$m=65536,t=3,p=4$18d+6G/MKcCsTCgUue0CuA$QwbXOqm/JZf5QtGjBIcM7vHAhyG8FryoqNXuno79ul4';

export interface CredentialVerifierDeps {
  hasher: PasswordVerifier;
  dummyHash?: string;
}

/**
 * Verifies credentials while performing comparable work for unknown users.
 */
export class CredentialVerifier {
  private readonly hasher: PasswordVerifier;
  private readonly dummyHash: string;

  public constructor(
    hasherOrDeps: PasswordVerifier | CredentialVerifierDeps,
    dummyHash?: string,
  ) {
    if (
      hasherOrDeps &&
      typeof (hasherOrDeps as PasswordVerifier).verify === 'function'
    ) {
      this.hasher = hasherOrDeps as PasswordVerifier;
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

/**
 * Resolves a CredentialVerifier from an optional verifier or hasher.
 */
export function resolveCredentialVerifier(
  verifier: CredentialVerifier | undefined,
  hasher:
    { verify(plain: string, digest: string): Promise<boolean> } | undefined,
): CredentialVerifier {
  if (verifier) return verifier;
  if (hasher) return new CredentialVerifier(hasher as PasswordVerifier);
  return new CredentialVerifier({
    hasher: {
      verify: async () => false,
    } as PasswordVerifier,
  } as CredentialVerifierDeps);
}
