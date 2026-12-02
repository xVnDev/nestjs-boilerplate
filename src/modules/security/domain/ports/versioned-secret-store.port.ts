/**
 * @file Versioned secret store port.
 */

import type { VersionedSecret } from '../value-objects/versioned-secret.vo.js';

/** Purpose namespace so signing and encryption versions advance separately. */
export type VersionedSecretPurpose = 'signing' | 'encryption' | string;

/**
 * Narrow contract for versioned secrets. A rotate publishes a new active
 * version without deleting the previous one; retire removes one version.
 */
export interface VersionedSecretStore {
  /** Returns the current active version, or null when none was published. */
  getActive(purpose?: VersionedSecretPurpose): Promise<VersionedSecret | null>;
  /** Returns the exact version, including a retired one only if still stored. */
  get(
    version: number,
    purpose?: VersionedSecretPurpose,
  ): Promise<VersionedSecret | null>;
  /** Publishes a new version and makes it the active one. */
  rotate(
    value: string,
    purpose?: VersionedSecretPurpose,
  ): Promise<VersionedSecret>;
  /** Removes one version from the store. */
  retire(version: number, purpose?: VersionedSecretPurpose): Promise<void>;
}

/** DI token for {@link VersionedSecretStore}. */
export const VERSIONED_SECRET_STORE = Symbol.for(
  'VERSIONED_SECRET_STORE',
) as any;
