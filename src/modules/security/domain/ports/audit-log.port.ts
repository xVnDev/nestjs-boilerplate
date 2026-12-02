/**
 * @file Append-only audit log port.
 */

import type { AuditEvent } from '../audit-event.js';

/** Filters supported by the audit log query side of the port. */
export interface AuditLogQuery {
  actorId?: string;
  action?: string;
  limit?: number;
}

/**
 * Narrow port for writing and querying immutable audit events.
 */
export interface AuditLogPort {
  append(event: AuditEvent): Promise<void>;
  query(query?: AuditLogQuery): Promise<AuditEvent[]>;
}

/** DI token for {@link AuditLogPort}. */
export const AUDIT_LOG = Symbol.for('AUDIT_LOG') as any;
