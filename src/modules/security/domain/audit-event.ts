/**
 * @file Structured, PII-free audit event value object.
 */

/** Outcome of the audited action. */
export type AuditOutcome = 'success' | 'failure' | 'denied';

/** Input used to construct an {@link AuditEvent}. */
export interface AuditEventInput {
  /** Authenticated actor, or an anonymous subject identifier. */
  actorId: string;
  /** Stable action name, e.g. `auth.login`. */
  action: string;
  /** Target of the action (user id, device id, resource name). */
  target: string;
  /** Whether the action succeeded, failed or was denied. */
  outcome: AuditOutcome;
  /** Hashed client IP — never the raw address. */
  ipHash: string;
  /** Hashed user-agent — never the raw header. */
  userAgentHash: string;
  /** Correlation/request id linking the event to a trace. */
  correlationId: string;
  /** When the event occurred; defaults to construction time. */
  occurredAt?: Date;
  /** Already-redacted, structured context. */
  metadata?: Record<string, unknown>;
}

/**
 * Immutable audit record. All identifying values are pre-hashed and metadata
 * must be passed through `redactAuditMetadata()` before construction.
 */
export class AuditEvent {
  public readonly actorId: string;
  public readonly action: string;
  public readonly target: string;
  public readonly outcome: AuditOutcome;
  public readonly ipHash: string;
  public readonly userAgentHash: string;
  public readonly correlationId: string;
  public readonly occurredAt: Date;
  public readonly metadata: Readonly<Record<string, unknown>>;

  public constructor(input: AuditEventInput) {
    this.actorId = input.actorId;
    this.action = input.action;
    this.target = input.target;
    this.outcome = input.outcome;
    this.ipHash = input.ipHash;
    this.userAgentHash = input.userAgentHash;
    this.correlationId = input.correlationId;
    this.occurredAt = input.occurredAt ?? new Date();
    this.metadata = Object.freeze({ ...input.metadata });
  }

  /** Creates an audit event from structured input. */
  public static create(input: AuditEventInput): AuditEvent {
    return new AuditEvent(input);
  }
}
