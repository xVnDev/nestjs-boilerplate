import type { EventEmitterModuleOptions } from '@nestjs/event-emitter';
import { eventEmitterConfig } from './event-emitter.config.js';

const loadConfig = () => eventEmitterConfig() as EventEmitterModuleOptions;

const originalEnv = process.env;

const envKeys = [
  'EVENT_EMITTER_WILDCARD',
  'EVENT_EMITTER_DELIMITER',
  'EVENT_EMITTER_MAX_LISTENERS',
  'EVENT_EMITTER_VERBOSE_MEMORY_LEAK',
] as const;

describe('eventEmitterConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    for (const key of envKeys) delete process.env[key];
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('defaults to a global wildcard bus', () => {
    expect(loadConfig()).toEqual({
      global: true,
      wildcard: true,
      delimiter: '.',
      maxListeners: 20,
      verboseMemoryLeak: true,
      ignoreErrors: false,
      inheritRequestContextId: false,
    });
  });

  it('reads every option from the environment', () => {
    process.env.EVENT_EMITTER_WILDCARD = 'false';
    process.env.EVENT_EMITTER_DELIMITER = ':';
    process.env.EVENT_EMITTER_MAX_LISTENERS = '50';
    process.env.EVENT_EMITTER_VERBOSE_MEMORY_LEAK = 'off';

    expect(loadConfig()).toMatchObject({
      wildcard: false,
      delimiter: ':',
      maxListeners: 50,
      verboseMemoryLeak: false,
    });
  });

  it('falls back to the default delimiter when it is empty', () => {
    process.env.EVENT_EMITTER_DELIMITER = '';
    expect(loadConfig().delimiter).toBe('.');
  });

  it('rejects a non-positive listener limit', () => {
    process.env.EVENT_EMITTER_MAX_LISTENERS = '0';
    expect(() => loadConfig()).toThrow();
  });
});
