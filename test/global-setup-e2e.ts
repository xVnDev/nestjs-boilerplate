import { DataSource } from 'typeorm';
import { Init1795719746297 } from '../src/migrations/1795719746297-Init.js';
import { AddUsersTable1795719746298 } from '../src/modules/user/infrastructure/persistence/migrations/1795719746298-AddUsersTable.js';
import { AddUserEmailVerified1795719746299 } from '../src/modules/user/infrastructure/persistence/migrations/1795719746299-AddUserEmailVerified.js';
import { AddAuditEventsTable1795719746300 } from '../src/migrations/1795719746300-add-audit-events-table.js';
import { AddVersionedSecretsTable1795719746301 } from '../src/migrations/1795719746301-add-versioned-secrets-table.js';
import { FieldEncryption1795719746302 } from '../src/migrations/1795719746302-FieldEncryption.js';
import { LockoutState1795719746302 } from '../src/migrations/1795719746302-LockoutState.js';
import { applyTestEncryptionEnv } from './support/test-encryption-env.js';

try {
  process.loadEnvFile();
} catch {
  // `.env` is optional; CI supplies `DATABASE_URL` directly.
}

// The global setup runs before per-file setup files, so it must apply the
// deterministic test keyring itself before running the field-encryption
// migration.
applyTestEncryptionEnv();

export default async function globalSetup() {
  const url = process.env.DATABASE_URL;
  if (!url) return;

  const dataSource = new DataSource({
    type: 'postgres',
    url,
    ssl:
      process.env.DATABASE_SSL === 'true' || process.env.DATABASE_SSL === '1',
    synchronize: false,
    migrations: [
      Init1795719746297,
      AddUsersTable1795719746298,
      AddUserEmailVerified1795719746299,
      AddAuditEventsTable1795719746300,
      AddVersionedSecretsTable1795719746301,
      FieldEncryption1795719746302,
      LockoutState1795719746302,
    ],
  });

  await dataSource.initialize();
  await dataSource.runMigrations();
  await dataSource.query(
    'TRUNCATE TABLE "users", "soft_delete_entity", "audit_events", "versioned_secrets" CASCADE',
  );
  await dataSource.destroy();
}
