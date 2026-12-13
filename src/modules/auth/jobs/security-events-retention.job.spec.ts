import { Logger } from '@nestjs/common';
import { SecurityEventsRepository } from '../services/security-events.repository.js';
import { SecurityEventsRetentionJob } from './security-events-retention.job.js';

const now = new Date('2026-12-13T03:00:00.000Z');

const create = (retentionDays = 90) => {
  const events = { purgeOlderThan: vi.fn().mockResolvedValue(0) };
  const job = new SecurityEventsRetentionJob(
    events as unknown as SecurityEventsRepository,
    { retentionDays },
  );

  return { job, events };
};

describe('SecurityEventsRetentionJob', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('deletes events older than the retention window', async () => {
    const { job, events } = create(90);
    const log = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);
    events.purgeOlderThan.mockResolvedValue(3);

    await job.run(now);

    expect(events.purgeOlderThan).toHaveBeenCalledWith(
      new Date('2026-09-14T03:00:00.000Z'),
    );
    expect(log).toHaveBeenCalledWith(
      'Deleted 3 security events older than 2026-09-14T03:00:00.000Z',
    );
  });

  it('reads the number of days from the configuration', async () => {
    const { job, events } = create(7);

    await job.run(now);

    expect(events.purgeOlderThan).toHaveBeenCalledWith(
      new Date('2026-12-06T03:00:00.000Z'),
    );
  });

  it('keeps every event while none is old enough', async () => {
    const { job, events } = create();
    const log = vi
      .spyOn(Logger.prototype, 'log')
      .mockImplementation(() => undefined);

    await job.run(now);

    expect(events.purgeOlderThan).toHaveBeenCalledOnce();
    expect(log).not.toHaveBeenCalled();
  });

  it('logs a database failure and lets the next run try again', async () => {
    const { job, events } = create();
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    events.purgeOlderThan.mockRejectedValue(new Error('connection lost'));

    await expect(job.run(now)).resolves.toBeUndefined();

    expect(error).toHaveBeenCalledWith(
      'Could not delete security events older than 2026-09-14T03:00:00.000Z',
      expect.stringContaining('connection lost'),
    );
  });

  it('logs a failure that is not an Error', async () => {
    const { job, events } = create();
    const error = vi
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    events.purgeOlderThan.mockRejectedValue('connection lost');

    await job.run(now);

    expect(error).toHaveBeenCalledWith(
      'Could not delete security events older than 2026-09-14T03:00:00.000Z',
      'connection lost',
    );
  });
});
