/**
 * @file Applies and reverts the append-only audit events migration on a clean
 * Postgres instance.
 */

import { DataSource } from 'typeorm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AddAuditEventsTable1795719746300 } from '../src/migrations/1795719746300-add-audit-events-table.js';
import {
  canStartPostgres,
  startPostgres,
} from './support/postgres-container.js';

describe.skipIf(!canStartPostgres())('audit events migration (e2e)', () => {
  let container: Awaited<ReturnType<typeof startPostgres>>['container'];
  let dataSource: DataSource;

  beforeAll(async () => {
    const pg = await startPostgres();
    container = pg.container;
    dataSource = new DataSource({
      type: 'postgres',
      url: pg.url,
      synchronize: false,
      migrations: [AddAuditEventsTable1795719746300],
      entities: [],
    });
    await dataSource.initialize();
  }, 60000);

  afterAll(async () => {
    if (dataSource?.isInitialized) await dataSource.destroy();
    if (container) await container.stop();
  });

  it('applies with actor/action indexes and reverts cleanly', async () => {
    await dataSource.runMigrations();
    const columns = await dataSource.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'audit_events'`,
    );
    expect(columns.map((c: { column_name: string }) => c.column_name)).toEqual(
      expect.arrayContaining(['actorId', 'action', 'ipHash', 'metadata']),
    );
    const indexes = await dataSource.query(
      `SELECT indexname FROM pg_indexes WHERE tablename = 'audit_events'`,
    );
    const names = indexes.map((i: { indexname: string }) => i.indexname);
    expect(names).toContain('IDX_audit_events_actorId');
    expect(names).toContain('IDX_audit_events_action');
    expect(await dataSource.showMigrations()).toBe(false);

    await dataSource.undoLastMigration();
    const tables = await dataSource.query(
      `SELECT table_name FROM information_schema.tables WHERE table_name = 'audit_events'`,
    );
    expect(tables).toHaveLength(0);
  });
});
