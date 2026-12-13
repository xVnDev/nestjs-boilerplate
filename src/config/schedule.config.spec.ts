import type { ScheduleModuleOptions } from '@nestjs/schedule';
import {
  scheduleConfig,
  securityEventsRetentionConfig,
} from './schedule.config.js';

const loadConfig = () => scheduleConfig() as ScheduleModuleOptions;

const loadRetention = () => securityEventsRetentionConfig();

const originalEnv = process.env;

const envKeys = [
  'SCHEDULE_CRON_JOBS',
  'SCHEDULE_INTERVALS',
  'SCHEDULE_TIMEOUTS',
  'AUTH_SECURITY_EVENTS_RETENTION_DAYS',
] as const;

describe('scheduleConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('enables every task type by default', () => {
    expect(loadConfig()).toEqual({
      cronJobs: true,
      intervals: true,
      timeouts: true,
    });
  });

  it('reads each task type from the environment', () => {
    process.env.SCHEDULE_CRON_JOBS = 'false';
    process.env.SCHEDULE_INTERVALS = 'off';
    process.env.SCHEDULE_TIMEOUTS = 'no';

    expect(loadConfig()).toEqual({
      cronJobs: false,
      intervals: false,
      timeouts: false,
    });
  });

  it('rejects a value that is not a boolean', () => {
    process.env.SCHEDULE_CRON_JOBS = 'sometimes';
    expect(() => loadConfig()).toThrow();
  });

  it('keeps ninety days of security events by default', () => {
    expect(loadRetention()).toEqual({ retentionDays: 90 });
  });

  it('reads the retention window from the environment', () => {
    process.env.AUTH_SECURITY_EVENTS_RETENTION_DAYS = '30';

    expect(loadRetention()).toEqual({ retentionDays: 30 });
  });

  it.each(['0', '-1', '1.5', 'ninety'])(
    'rejects the invalid retention window %s',
    (value) => {
      process.env.AUTH_SECURITY_EVENTS_RETENTION_DAYS = value;
      expect(() => loadRetention()).toThrow();
    },
  );
});
