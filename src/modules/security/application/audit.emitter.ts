/**
 * @file Single entry point for emitting structured, redacted audit events.
 */

import { Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import { AuditEvent, type AuditOutcome } from '../domain/audit-event.js';
import { redactAuditMetadata } from '../domain/audit-redaction.js';
import {
  AUDIT_LOG,
  type AuditLogPort,
} from '../domain/ports/audit-log.port.js';

/** Input accepted by the audit emitter. */
export interface AuditEmission {
  /** Authenticated actor id, or a hashed identifier for anonymous callers. */
  actorId: string;
  /** Stable action name. */
  action: string;
  /** Non-PII target identifier. */
  target: string;
  /** Outcome of the action. */
  outcome: AuditOutcome;
  /** Raw client IP — hashed before it reaches the audit log. */
  ip?: string;
  /** Raw user-agent — hashed before it reaches the audit log. */
  userAgent?: string;
  /** Correlation id; generated when absent. */
  correlationId?: string;
  /** Structured context; redacted before it reaches the audit log. */
  metadata?: Record<string, unknown>;
  /** Explicit event time; defaults to emission time. */
  occurredAt?: Date;
}

/** Minimal surface consumed by use cases; keeps edges thin. */
export type AuditEmitterLike = Pick<AuditEmitter, 'emit'>;

/** Hashes an identifying value so raw PII never enters an audit event. */
export function hashAuditIdentifier(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function isAuditLog(value: unknown): value is AuditLogPort {
  return (
    !!value &&
    typeof (value as { append?: unknown }).append === 'function' &&
    typeof (value as { query?: unknown }).query === 'function'
  );
}

/** Duck-typed guard used by use cases with injected ports. */
export function isAuditEmitter(value: unknown): value is AuditEmitterLike {
  return !!value && typeof (value as { emit?: unknown }).emit === 'function';
}

/**
 * Thin application service: builds a redacted `AuditEvent` and appends it.
 * Emission failures are contained so security controls never break a flow.
 */
@Injectable()
export class AuditEmitter {
  private readonly log?: AuditLogPort;

  public constructor(...args: unknown[]) {
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isAuditLog(arg)) this.log = arg;
    }
  }

  /** Appends one structured audit event. */
  public async emit(input: AuditEmission): Promise<void> {
    if (!this.log) return;
    try {
      await this.log.append(
        AuditEvent.create({
          actorId: input.actorId,
          action: input.action,
          target: input.target,
          outcome: input.outcome,
          ipHash: hashAuditIdentifier(input.ip ?? ''),
          userAgentHash: hashAuditIdentifier(input.userAgent ?? ''),
          correlationId: input.correlationId ?? randomUUID(),
          occurredAt: input.occurredAt,
          metadata: redactAuditMetadata(input.metadata ?? {}),
        }),
      );
    } catch {
      /* Audit delivery must never crash the calling use case. */
    }
  }
}

export { AUDIT_LOG };
