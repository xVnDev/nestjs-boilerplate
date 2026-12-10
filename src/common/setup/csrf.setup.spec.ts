import type { INestApplication } from '@nestjs/common';
import { csrfConfig, type CsrfConfig } from '../../config/index.js';
import { setupCsrf } from './csrf.setup.js';

const createApp = () => {
  const enableCsrfProtection = vi.fn();
  const app = {
    get: vi.fn(() => ({
      getOrThrow: (): CsrfConfig => csrfConfig() as CsrfConfig,
    })),
    enableCsrfProtection,
  };

  return { app: app as unknown as INestApplication, enableCsrfProtection };
};

const originalEnv = process.env;

describe('setupCsrf', () => {
  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.CSRF_ENABLED;
    delete process.env.CSRF_TRUSTED_ORIGINS;
    delete process.env.CSRF_EXCLUDE;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('enables the protection with the configured options', () => {
    process.env.CSRF_TRUSTED_ORIGINS = 'https://admin.test';
    process.env.CSRF_EXCLUDE = 'webhooks/stripe';
    const { app, enableCsrfProtection } = createApp();

    setupCsrf(app);

    expect(enableCsrfProtection).toHaveBeenCalledWith({
      trustedOrigins: ['https://admin.test'],
      exclude: ['webhooks/stripe'],
    });
  });

  it('enables the protection with the defaults', () => {
    const { app, enableCsrfProtection } = createApp();

    setupCsrf(app);

    expect(enableCsrfProtection).toHaveBeenCalledWith({});
  });

  it('enables nothing when CSRF protection is disabled', () => {
    process.env.CSRF_ENABLED = 'false';
    const { app, enableCsrfProtection } = createApp();

    setupCsrf(app);

    expect(enableCsrfProtection).not.toHaveBeenCalled();
  });
});
