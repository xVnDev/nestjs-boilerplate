/**
 * @file In-memory append-only audit log fallback adapter.
 */

import { AuditEvent } from '../domain/audit-event.js';
import type {
  AuditLogPort,
  AuditLogQuery,
} from '../domain/ports/audit-log.port.js';

/**
 * Production-shaped in-memory audit log. Events are copied on append and no
 * update or delete path exists: the log can only grow.
 */
export class AuditLogMemoryAdapter implements AuditLogPort {
  private readonly events: AuditEvent[] = [];

  public async append(event: AuditEvent): Promise<void> {
    this.events.push(
      AuditEvent.create({
        actorId: event.actorId,
        action: event.action,
        target: event.target,
        outcome: event.outcome,
        ipHash: event.ipHash,
        userAgentHash: event.userAgentHash,
        correlationId: event.correlationId,
        occurredAt: event.occurredAt,
        metadata: { ...event.metadata },
      }),
    );
  }

  public async query(query: AuditLogQuery = {}): Promise<AuditEvent[]> {
    let result = [...this.events];
    if (query.actorId) {
      result = result.filter((event) => event.actorId === query.actorId);
    }
    if (query.action) {
      result = result.filter((event) => event.action === query.action);
    }
    if (query.limit !== undefined) {
      result = result.slice(0, Math.max(0, query.limit));
    }
    return result;
  }
}

export const InMemoryAuditLogAdapter = AuditLogMemoryAdapter;
export const MemoryAuditLogAdapter = AuditLogMemoryAdapter;
