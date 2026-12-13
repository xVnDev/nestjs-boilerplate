import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  SECURITY_EVENT,
  type SecurityEvent,
} from '../events/security-events.js';
import {
  SecurityEventsService,
  redactMetadata,
} from '../services/security-events.service.js';

/**
 * Turns the security events the auth flows publish into audit rows.
 *
 * One listener handles every event name, and the row is written before the
 * event is logged. The log repeats the event without its credentials: the
 * same redaction that guards the table runs on the metadata first, so a
 * password, a token or a hash that a flow adds by mistake never reaches a log
 * collector. A write failure leaves the request alone; the event emitter logs
 * it.
 */
@Injectable()
export class AuthSecurityListener {
  private readonly logger = new Logger(AuthSecurityListener.name);

  constructor(private readonly events: SecurityEventsService) {}

  @OnEvent(SECURITY_EVENT)
  async handle(event: SecurityEvent): Promise<void> {
    await this.events.record(event);

    this.logger.log({
      message: 'Security event recorded',
      type: event.type,
      userId: event.userId ?? null,
      ip: event.ip ?? null,
      userAgent: event.userAgent ?? null,
      metadata: event.metadata ? redactMetadata(event.metadata) : null,
    });
  }
}
