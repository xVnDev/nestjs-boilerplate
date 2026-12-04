/**
 * @file Standalone TypeORM data source for the CLI and migrations.
 */

import { DataSource } from 'typeorm';
import { databaseConfig } from './database.config.js';
import type { DatabaseConfig } from './database.config.js';
import { SoftDeleteEntity } from '../../modules/shared/infrastructure/persistence/soft-delete.entity.js';
import { UserOrmEntity } from '../../modules/user/infrastructure/persistence/user.orm-entity.js';
import { Init1795719746297 } from '../../migrations/1795719746297-Init.js';
import { AddUsersTable1795719746298 } from '../../modules/user/infrastructure/persistence/migrations/1795719746298-AddUsersTable.js';
import { AuditEventOrmEntity } from '../../modules/security/adapters/audit-event.orm-entity.js';
import { VersionedSecretOrmEntity } from '../../modules/security/adapters/versioned-secret.orm-entity.js';
import { AddAuditEventsTable1795719746300 } from '../../migrations/1795719746300-add-audit-events-table.js';
import { AddVersionedSecretsTable1795719746301 } from '../../migrations/1795719746301-add-versioned-secrets-table.js';
import { FieldEncryption1795719746302 } from '../../migrations/1795719746302-FieldEncryption.js';
import { LockoutState1795719746302 } from '../../migrations/1795719746302-LockoutState.js';

const config = databaseConfig() as unknown as DatabaseConfig;

/**
 * Standalone data source reused by TypeORM CLI commands.
 */
export const dataSource = new DataSource({
  type: 'postgres',
  url: config.url,
  ssl: config.ssl,
  poolSize: config.poolSize,
  logging: config.logging,
  synchronize: config.synchronize,
  uuidExtension: 'pgcrypto',
  entities: [
    SoftDeleteEntity,
    UserOrmEntity,
    AuditEventOrmEntity,
    VersionedSecretOrmEntity,
  ],
  migrations: [
    Init1795719746297,
    AddUsersTable1795719746298,
    AddAuditEventsTable1795719746300,
    AddVersionedSecretsTable1795719746301,
    FieldEncryption1795719746302,
    LockoutState1795719746302,
  ],
});
