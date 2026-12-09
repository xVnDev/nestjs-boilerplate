import type { ScheduleModuleOptions } from '@nestjs/schedule';
import { scheduleConfig } from './schedule.config.js';

const loadConfig = () => scheduleConfig() as ScheduleModuleOptions;

const originalEnv = process.env;

const envKeys = [
  'SCHEDULE_CRON_JOBS',
  'SCHEDULE_INTERVALS',
  'SCHEDULE_TIMEOUTS',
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
});
