/**
 * @file Applies and reverts the versioned secrets migration on a clean
 * Postgres instance.
 */

import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AddVersionedSecretsTable1795719746301 } from '../src/migrations/1795719746301-add-versioned-secrets-table.js';
import {
  canStartPostgres,
  startPostgres,
} from './support/postgres-container.js';

describe.skipIf(!canStartPostgres())(
  'versioned secrets migration (e2e)',
  () => {
    let container: Awaited<ReturnType<typeof startPostgres>>['container'];
    let dataSource: DataSource;

    beforeAll(async () => {
      const pg = await startPostgres();
      container = pg.container;
      dataSource = new DataSource({
        type: 'postgres',
        url: pg.url,
        synchronize: false,
        migrations: [AddVersionedSecretsTable1795719746301],
        entities: [],
      });
      await dataSource.initialize();
    }, 60000);

    afterAll(async () => {
      if (dataSource?.isInitialized) await dataSource.destroy();
      if (container) await container.stop();
    });

    it('applies with a ciphertext column and purpose/version uniqueness', async () => {
      await dataSource.runMigrations();

      const columns: Array<{ column_name: string }> = await dataSource.query(
        `SELECT column_name FROM information_schema.columns WHERE table_name = 'versioned_secrets' ORDER BY ordinal_position`,
      );
      expect(columns.map((column) => column.column_name)).toEqual([
        'id',
        'purpose',
        'version',
        'ciphertext',
        'createdAt',
        'isActive',
      ]);
      expect(columns.map((column) => column.column_name)).not.toContain(
        'value',
      );

      const indexes: Array<{ indexname: string }> = await dataSource.query(
        `SELECT indexname FROM pg_indexes WHERE tablename = 'versioned_secrets' ORDER BY indexname`,
      );
      expect(indexes.map((index) => index.indexname)).toEqual(
        expect.arrayContaining([
          'UQ_versioned_secrets_purpose_version',
          'IDX_versioned_secrets_purpose_active',
        ]),
      );
    });

    it('reverts the table and both indexes', async () => {
      await dataSource.undoLastMigration();

      const tables: Array<{ table_name: string }> = await dataSource.query(
        `SELECT table_name FROM information_schema.tables WHERE table_name = 'versioned_secrets'`,
      );
      expect(tables).toHaveLength(0);
    });
  },
);
