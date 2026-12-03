/**
 * @file Unit tests and conformance for the append-only Postgres audit log.
 */

import { describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import { AuditEvent } from '../domain/audit-event.js';
import { redactAuditMetadata } from '../domain/audit-redaction.js';
import { defineAuditLogConformance } from '../../../../test/conformance/audit-log.conformance.js';
import type { AuditEventOrmEntity } from './audit-event.orm-entity.js';
import { AuditLogTypeOrmAdapter } from './audit-log.typeorm.adapter.js';

class FakeRepository {
  public readonly rows: AuditEventOrmEntity[] = [];
  public readonly insert = vi.fn(async (row: any) => {
    this.rows.push({
      ...row,
      id: `row-${this.rows.length + 1}`,
    } as AuditEventOrmEntity);
    return { raw: [], generatedMaps: [], identifiers: [] };
  });
  public readonly find = vi.fn(async (options: any) => {
    let rows = [...this.rows];
    if (options?.where?.actorId) {
      rows = rows.filter((row) => row.actorId === options.where.actorId);
    }
    if (options?.where?.action) {
      rows = rows.filter((row) => row.action === options.where.action);
    }
    if (options?.take !== undefined) rows = rows.slice(0, options.take);
    return rows;
  });
  public readonly update = vi.fn();
  public readonly delete = vi.fn();
  public readonly save = vi.fn();
  public readonly softDelete = vi.fn();
  public readonly remove = vi.fn();
}

function adapterWith(repository: FakeRepository) {
  return new AuditLogTypeOrmAdapter(
    repository as unknown as Repository<AuditEventOrmEntity>,
  );
}

defineAuditLogConformance([
  {
    name: 'TypeORM',
    create: () => adapterWith(new FakeRepository()),
  },
]);

describe('AuditLogTypeOrmAdapter', () => {
  it('only inserts and selects — never updates or deletes', async () => {
    const repository = new FakeRepository();
    const adapter = adapterWith(repository);
    await adapter.append(
      AuditEvent.create({
        actorId: 'u1',
        action: 'auth.login',
        target: 'u1',
        outcome: 'success',
        ipHash: 'ip',
        userAgentHash: 'ua',
        correlationId: 'c1',
      }),
    );
    await adapter.query({ actorId: 'u1', action: 'auth.login', limit: 1 });
    expect(repository.insert).toHaveBeenCalledTimes(1);
    expect(repository.find).toHaveBeenCalledWith({
      where: { actorId: 'u1', action: 'auth.login' },
      order: { occurredAt: 'ASC' },
      take: 1,
    });
    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.delete).not.toHaveBeenCalled();
    expect(repository.save).not.toHaveBeenCalled();
    expect(repository.softDelete).not.toHaveBeenCalled();
    expect(repository.remove).not.toHaveBeenCalled();
    expect(
      Object.getOwnPropertyNames(AuditLogTypeOrmAdapter.prototype),
    ).toEqual(['constructor', 'append', 'query']);
  });

  it('persists only redacted metadata and hashed identifiers', async () => {
    const repository = new FakeRepository();
    const adapter = adapterWith(repository);
    await adapter.append(
      AuditEvent.create({
        actorId: 'u1',
        action: 'auth.login',
        target: 'u1',
        outcome: 'failure',
        ipHash: 'ip-hash',
        userAgentHash: 'ua-hash',
        correlationId: 'c1',
        metadata: redactAuditMetadata({
          email: 'user@example.com',
          password: 'hunter2',
          token: 'token-value',
          attempts: 2,
        }),
      }),
    );

    const serialized = JSON.stringify(repository.rows);
    expect(serialized).not.toContain('user@example.com');
    expect(serialized).not.toContain('hunter2');
    expect(serialized).not.toContain('token-value');
    expect(serialized).not.toContain('203.0.113.9');
    expect(serialized).toContain('attempts');
    expect(repository.update).not.toHaveBeenCalled();
    expect(repository.delete).not.toHaveBeenCalled();
  });

  it('defaults null metadata from persistence to an empty object', async () => {
    const repository = new FakeRepository();
    repository.rows.push({
      id: 'row-1',
      actorId: 'u1',
      action: 'auth.login',
      target: 'u1',
      outcome: 'success',
      ipHash: 'ip',
      userAgentHash: 'ua',
      correlationId: 'c1',
      occurredAt: new Date('2026-01-01T00:00:00.000Z'),
      metadata: null as any,
    });
    const found = await adapterWith(repository).query();
    expect(found[0].metadata).toEqual({});
  });
});
