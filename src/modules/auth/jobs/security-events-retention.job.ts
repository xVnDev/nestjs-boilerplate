import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { securityEventsRetentionConfig } from '../../../config/schedule.config.js';
import { SecurityEventsRepository } from '../services/security-events.repository.js';

/** One day in milliseconds. */
const DAY_MS = 24 * 60 * 60 * 1_000;

/**
 * Deletes the audit rows that fell out of the retention window.
 *
 * `security_events` is append-only for the app, so it would grow with every
 * sign-in, password change and API key forever. One nightly run deletes what
 * is older than `AUTH_SECURITY_EVENTS_RETENTION_DAYS`, leaving the window an
 * incident is still investigated in. A failure is logged and the next run
 * tries again; it never reaches a request.
 */
@Injectable()
export class SecurityEventsRetentionJob {
  private readonly logger = new Logger(SecurityEventsRetentionJob.name);

  constructor(
    private readonly events: SecurityEventsRepository,
    @Inject(securityEventsRetentionConfig.KEY)
    private readonly config: ConfigType<typeof securityEventsRetentionConfig>,
  ) {}

  /** Runs every day at 03:00, after the audit of the previous day settles. */
  @Cron(CronExpression.EVERY_DAY_AT_3AM, {
    name: 'security-events-retention',
  })
  async run(now = new Date()): Promise<void> {
    const days = this.config.retentionDays;
    const cutoff = new Date(now.getTime() - days * DAY_MS);

    try {
      const deleted = await this.events.purgeOlderThan(cutoff);

      if (deleted > 0) {
        this.logger.log(
          `Deleted ${deleted} security events older than ${cutoff.toISOString()}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Could not delete security events older than ${cutoff.toISOString()}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }
}
