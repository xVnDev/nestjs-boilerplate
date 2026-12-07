import type { ObserveOptions } from '@nestjs/observe';
import { observeConfig } from './observe.config.js';

const loadConfig = () => observeConfig() as ObserveOptions;

const originalEnv = process.env;

describe('observeConfig', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.OBSERVE_APP_KEY;
    delete process.env.OBSERVE_APP_SECRET;
    delete process.env.OBSERVE_SERVICE_ID;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('leaves the credentials empty when they are not configured', () => {
    expect(loadConfig()).toEqual({
      appKey: undefined,
      appSecret: undefined,
      serviceId: 'nestjs-boilerplate',
    });
  });

  it('reads the credentials and the service id from the environment', () => {
    process.env.OBSERVE_APP_KEY = 'key';
    process.env.OBSERVE_APP_SECRET = 'secret';
    process.env.OBSERVE_SERVICE_ID = 'service';

    expect(loadConfig()).toEqual({
      appKey: 'key',
      appSecret: 'secret',
      serviceId: 'service',
    });
  });

  it('falls back to the default service id when it is not set', () => {
    process.env.OBSERVE_APP_KEY = 'key';
    process.env.OBSERVE_APP_SECRET = 'secret';

    expect(loadConfig().serviceId).toBe('nestjs-boilerplate');
  });
});
