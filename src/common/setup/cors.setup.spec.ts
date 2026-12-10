import type { INestApplication } from '@nestjs/common';
import { corsConfig, type CorsConfig } from '../../config/index.js';
import { setupCors } from './cors.setup.js';

const createApp = () => {
  const enableCors = vi.fn();
  const app = {
    get: vi.fn(() => ({
      getOrThrow: (): CorsConfig => corsConfig() as CorsConfig,
    })),
    enableCors,
  };

  return { app: app as unknown as INestApplication, enableCors };
};

const originalEnv = process.env;

describe('setupCors', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.CORS_ENABLED;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('applies the configured CORS options', () => {
    const { app, enableCors } = createApp();

    setupCors(app);

    expect(enableCors).toHaveBeenCalledWith({
      origin: '*',
      methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE'],
      credentials: false,
      maxAge: 86_400,
    });
  });

  it('applies nothing when CORS is disabled', () => {
    process.env.CORS_ENABLED = 'false';
    const { app, enableCors } = createApp();

    setupCors(app);

    expect(enableCors).not.toHaveBeenCalled();
  });
});
