/**
 * @file Append-only Postgres audit log adapter.
 *
 * Only `insert` and `find` are used: the adapter exposes no update, delete or
 * soft-delete path, so stored events are immutable by construction.
 */

import { Injectable } from '@nestjs/common';
import type { Repository } from 'typeorm';
import { AuditEvent } from '../domain/audit-event.js';
import type {
  AuditLogPort,
  AuditLogQuery,
} from '../domain/ports/audit-log.port.js';
import type { AuditEventOrmEntity } from './audit-event.orm-entity.js';

@Injectable()
export class AuditLogTypeOrmAdapter implements AuditLogPort {
  public constructor(
    private readonly repository: Repository<AuditEventOrmEntity>,
  ) {}

  public async append(event: AuditEvent): Promise<void> {
    const row: Omit<AuditEventOrmEntity, 'id'> = {
      actorId: event.actorId,
      action: event.action,
      target: event.target,
      outcome: event.outcome,
      ipHash: event.ipHash,
      userAgentHash: event.userAgentHash,
      correlationId: event.correlationId,
      occurredAt: event.occurredAt,
      metadata: { ...event.metadata },
    };
    await this.repository.insert(row as any);
  }

  public async query(query: AuditLogQuery = {}): Promise<AuditEvent[]> {
    const where: Record<string, string> = {};
    if (query.actorId) where.actorId = query.actorId;
    if (query.action) where.action = query.action;
    const rows = await this.repository.find({
      where: where as any,
      order: { occurredAt: 'ASC' } as any,
      take: query.limit,
    });
    return rows.map((row) =>
      AuditEvent.create({
        actorId: row.actorId,
        action: row.action,
        target: row.target,
        outcome: row.outcome,
        ipHash: row.ipHash,
        userAgentHash: row.userAgentHash,
        correlationId: row.correlationId,
        occurredAt: row.occurredAt,
        metadata: row.metadata ?? {},
      }),
    );
  }
}
