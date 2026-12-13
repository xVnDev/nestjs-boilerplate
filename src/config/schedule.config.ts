import { registerAs } from '@nestjs/config';
import type { ScheduleModuleOptions } from '@nestjs/schedule';
import { z } from 'zod';

/**
 * Which declarative task types the scheduler scans for.
 *
 * All three are on by default; turning one off skips its decorators
 * (`@Cron`, `@Interval`, `@Timeout`) without removing them from the providers.
 *
 * @see https://docs.nestjs.com/techniques/task-scheduling
 */
export const scheduleOptions = (): ScheduleModuleOptions => ({
  cronJobs: z.stringbool().default(true).parse(process.env.SCHEDULE_CRON_JOBS),
  intervals: z.stringbool().default(true).parse(process.env.SCHEDULE_INTERVALS),
  timeouts: z.stringbool().default(true).parse(process.env.SCHEDULE_TIMEOUTS),
});

export const scheduleConfig = registerAs('schedule', scheduleOptions);

/**
 * Environment rules for the audit-trail cleanup.
 *
 * Kept beside `scheduleOptions` and spread into `envValidationSchema`, so a
 * bad value stops the boot rather than the first nightly run.
 */
export const securityEventsRetentionEnvSchema = {
  // How many days of security events the audit trail keeps.
  AUTH_SECURITY_EVENTS_RETENTION_DAYS: z.coerce
    .number()
    .int()
    .positive()
    .default(90),
};

/** The shape `securityEventsRetentionConfig` exposes under its name. */
export type SecurityEventsRetentionConfig = {
  retentionDays: number;
};

/**
 * How long `security_events` keeps a row.
 *
 * The nightly job deletes what is older than this many days, so the table
 * cannot grow without limit while still leaving a quarter of a year to
 * investigate an incident.
 */
export const securityEventsRetentionConfig =
  registerAs<SecurityEventsRetentionConfig>('securityEventsRetention', () => {
    const env = z.object(securityEventsRetentionEnvSchema).parse({
      AUTH_SECURITY_EVENTS_RETENTION_DAYS:
        process.env.AUTH_SECURITY_EVENTS_RETENTION_DAYS,
    });

    return { retentionDays: env.AUTH_SECURITY_EVENTS_RETENTION_DAYS };
  });
