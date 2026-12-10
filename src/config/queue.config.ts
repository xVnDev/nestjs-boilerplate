import type { BullRootModuleOptions } from '@nestjs/bullmq';
import { registerAs } from '@nestjs/config';
import { z } from 'zod';
import { redisConnectionOptions } from '../common/utils/redis.util.js';

export interface QueueConfig extends BullRootModuleOptions {
  /** Registers the BullMQ root configuration only when `true`. */
  enabled: boolean;
}

/**
 * Whether the queue module should be registered.
 *
 * BullMQ needs a reachable Redis instance as soon as a queue is instantiated,
 * so the module stays off until `QUEUE_ENABLED` is set. That keeps the app
 * bootable - and the tests green - on a machine without Redis.
 */
export const isQueueEnabled = (env: NodeJS.ProcessEnv = process.env): boolean =>
  z.stringbool().default(false).parse(env.QUEUE_ENABLED);

/**
 * Shared BullMQ options for every queue in the app.
 *
 * @see https://docs.nestjs.com/application/queues
 */
export const queueConfig = registerAs<QueueConfig>('queue', () => ({
  enabled: isQueueEnabled(),
  // Namespace for every key BullMQ writes to Redis.
  prefix: process.env.QUEUE_PREFIX || 'queue',
  connection: redisConnectionOptions(),
  defaultJobOptions: {
    // Retry a failed job with exponential backoff before giving up.
    attempts: z.coerce
      .number()
      .int()
      .positive()
      .default(3)
      .parse(process.env.QUEUE_JOB_ATTEMPTS),
    backoff: {
      type: 'exponential',
      delay: z.coerce
        .number()
        .int()
        .positive()
        .default(1_000)
        .parse(process.env.QUEUE_JOB_BACKOFF_DELAY),
    },
    // Keep the job history bounded instead of growing Redis forever.
    removeOnComplete: {
      count: z.coerce
        .number()
        .int()
        .min(0)
        .default(1_000)
        .parse(process.env.QUEUE_REMOVE_ON_COMPLETE),
    },
    removeOnFail: {
      count: z.coerce
        .number()
        .int()
        .min(0)
        .default(5_000)
        .parse(process.env.QUEUE_REMOVE_ON_FAIL),
    },
  },
}));
