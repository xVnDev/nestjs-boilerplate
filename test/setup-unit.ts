/**
 * @file Unit/full-suite setup: deterministic encryption settings.
 *
 * Module wiring specs compile modules that import `CryptoModule`, which
 * validates the encryption keyring at boot. Applying the shared test keyring
 * keeps those specs independent of a developer's `.env`.
 */

import { applyTestEncryption } from './support/test-encryption-env.js';

applyTestEncryption();

// Unit tests must never talk to a real database. Module decorators evaluate
// `isDatabaseConfigured()` at import time, so a `DATABASE_URL` inherited from
// `.env` or leaked by another spec would register TypeORM providers and make
// wiring specs order-dependent and flaky. Each spec that exercises database
// configuration sets the variable explicitly for its own scope.
delete process.env.DATABASE_URL;
