/**
 * @file Deterministic encryption settings shared by tests and migrations.
 *
 * Tests must be reproducible and independent of a developer's local `.env` or
 * of CI-provided secrets, so both the per-file setup and the global migration
 * setup boot with the same non-secret 32-byte keyring.
 */

import { registerBlindIndexKey } from '../../src/common/crypto/blind-index.js';

/** Active key id used by every test run. */
export const TEST_ENCRYPTION_ACTIVE_KID = 'v1';

/** Base64-encoded 32-byte data-encryption key for test runs. */
export const TEST_ENCRYPTION_KEY = Buffer.alloc(32, 0x2a).toString('base64');

/** Base64-encoded 32-byte blind-index key for test runs. */
export const TEST_BLIND_INDEX_KEY = Buffer.alloc(32, 0x2b).toString('base64');

/**
 * Overrides the encryption env vars with the deterministic test keyring.
 */
export function applyTestEncryptionEnv(): void {
  process.env.ENCRYPTION_ACTIVE_KID = TEST_ENCRYPTION_ACTIVE_KID;
  process.env.ENCRYPTION_KEYS = JSON.stringify([
    { kid: TEST_ENCRYPTION_ACTIVE_KID, key: TEST_ENCRYPTION_KEY },
  ]);
  process.env.ENCRYPTION_BLIND_INDEX_KEY = TEST_BLIND_INDEX_KEY;
}

/**
 * Applies the test keyring and registers it for repository adapters that use
 * the blind-index helper outside of a Nest application context.
 */
export function applyTestEncryption(): void {
  applyTestEncryptionEnv();
  registerBlindIndexKey(TEST_BLIND_INDEX_KEY);
}
