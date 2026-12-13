import { Injectable } from '@nestjs/common';
import type { SecurityEventEntity } from '../entities/security-event.entity.js';
import {
  SecurityEventsRepository,
  type NewSecurityEvent,
} from './security-events.repository.js';

/** The default number of events one history request answers. */
export const securityEventsPageSize = 50;

/** Keys whose value is a credential or a secret, whatever the event. */
const secretKey =
  /(password|passwd|secret|token|hash|authorization|cookie|credential|api[-_]?key|session)/i;

/** What replaces a secret value, so the shape of the event stays readable. */
export const redacted = '[redacted]';

/**
 * A copy of the metadata with every secret replaced.
 *
 * Events describe what happened, not the material it happened with. The
 * listener and the flows that record an event pass their details here, and a
 * password, a token, a hash or a session id never reaches the table even when
 * a caller adds one by mistake. Arrays and nested objects are walked too.
 */
export const redactMetadata = (
  value: Record<string, unknown>,
): Record<string, unknown> => {
  const walk = (input: unknown): unknown => {
    if (Array.isArray(input)) {
      return input.map(walk);
    }

    if (input instanceof Date) {
      return input.toISOString();
    }

    if (input !== null && typeof input === 'object') {
      return Object.fromEntries(
        Object.entries(input as Record<string, unknown>).map(
          ([key, nested]) => [
            key,
            secretKey.test(key) ? redacted : walk(nested),
          ],
        ),
      );
    }

    return input;
  };

  return walk(value) as Record<string, unknown>;
};

/**
 * Writes the audit trail, reads one account's history and removes old rows.
 *
 * Recording never changes the event the caller described: only credentials in
 * `metadata` are replaced. A caller that omits the optional columns gets
 * `NULL`, which is what the table expects for an event with no account, no
 * client address or no details.
 */
@Injectable()
export class SecurityEventsService {
  constructor(private readonly events: SecurityEventsRepository) {}

  async record(event: NewSecurityEvent): Promise<void> {
    await this.events.record({
      ...event,
      userId: event.userId ?? null,
      ip: event.ip ?? null,
      userAgent: event.userAgent ?? null,
      metadata: event.metadata ? redactMetadata(event.metadata) : null,
    });
  }

  /** One account's newest events, newest first. */
  listForUser(
    userId: string,
    limit = securityEventsPageSize,
  ): Promise<SecurityEventEntity[]> {
    return this.events.listForUser(userId, limit);
  }

  /** Deletes the events created before `cutoff` and answers how many went. */
  purgeOlderThan(cutoff: Date): Promise<number> {
    return this.events.purgeOlderThan(cutoff);
  }
}
