/**
 * @file Unit tests for the audit events migration.
 */

import { describe, expect, it, vi } from 'vitest';
import type { QueryRunner } from 'typeorm';
import { AddAuditEventsTable1795719746300 } from './1795719746300-add-audit-events-table.js';

describe('AddAuditEventsTable1795719746300', () => {
  it('creates the append-only table and its two indexes on up', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    const migration = new AddAuditEventsTable1795719746300();
    expect(migration.name).toBe('AddAuditEventsTable1795719746300');
    await migration.up({ query } as unknown as QueryRunner);
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[0][0]).toContain('CREATE TABLE "audit_events"');
    expect(query.mock.calls[0][0]).toContain('"metadata" jsonb');
    expect(query.mock.calls[1][0]).toContain(
      'CREATE INDEX "IDX_audit_events_actorId"',
    );
    expect(query.mock.calls[2][0]).toContain(
      'CREATE INDEX "IDX_audit_events_action"',
    );
  });

  it('drops indexes and table on down', async () => {
    const query = vi.fn().mockResolvedValue(undefined);
    await new AddAuditEventsTable1795719746300().down({
      query,
    } as unknown as QueryRunner);
    expect(query.mock.calls.map((call) => call[0])).toEqual([
      'DROP INDEX "public"."IDX_audit_events_action"',
      'DROP INDEX "public"."IDX_audit_events_actorId"',
      'DROP TABLE "audit_events"',
    ]);
  });
});
