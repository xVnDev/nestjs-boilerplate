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
