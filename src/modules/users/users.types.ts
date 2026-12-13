/** The roles a user can hold. Policies read them to make decisions. */
export type Role = 'customer' | 'staff' | 'admin';

/**
 * An account as the app passes it around. The password hash never travels
 * with it: only {@link UserCredentials} carries that, for sign-in and resets.
 */
export interface User {
  id: string;
  /** Stored trimmed, in Unicode NFC and lowercased. */
  email: string;
  emailVerified: boolean;
  roles: Role[];
  /** The language the account reads; the default locale when never chosen. */
  locale: string;
  createdAt: Date;
  updatedAt: Date;
}

/** What verifying a password needs: the account and its stored hash. */
export interface UserCredentials {
  id: string;
  email: string;
  /** `null` for an account without a password, such as an OIDC-only one. */
  passwordHash: string | null;
}
