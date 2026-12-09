import { registerAs } from '@nestjs/config';
import type { EventEmitterModuleOptions } from '@nestjs/event-emitter';
import { z } from 'zod';

/**
 * In-process event bus options.
 *
 * Wildcards are enabled by default so listeners can subscribe to a namespace
 * (`order.*`) instead of every event name. The bus is global, so providers can
 * inject `EventEmitter2` without importing the module again.
 *
 * @see https://docs.nestjs.com/application/events
 */
export const eventEmitterOptions = (): EventEmitterModuleOptions => ({
  global: true,
  // Allow `order.*` and `**` listener patterns.
  wildcard: z
    .stringbool()
    .default(true)
    .parse(process.env.EVENT_EMITTER_WILDCARD),
  // Separator between the segments of a namespaced event name.
  delimiter: process.env.EVENT_EMITTER_DELIMITER || '.',
  // Warn when an event has more listeners than this.
  maxListeners: z.coerce
    .number()
    .int()
    .positive()
    .default(20)
    .parse(process.env.EVENT_EMITTER_MAX_LISTENERS),
  // Name the event in the memory leak warning.
  verboseMemoryLeak: z
    .stringbool()
    .default(true)
    .parse(process.env.EVENT_EMITTER_VERBOSE_MEMORY_LEAK),
  // An `error` event without a listener is ignored instead of crashing.
  ignoreErrors: false,
  // Event listeners reuse the request DI sub-tree of the request payload.
  inheritRequestContextId: false,
});

export const eventEmitterConfig = registerAs(
  'eventEmitter',
  eventEmitterOptions,
);
