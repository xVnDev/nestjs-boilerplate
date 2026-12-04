import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config.js';

const config = mergeConfig(base, defineConfig({
  test: {
    include: ['test/**/*.e2e-spec.ts', 'test/**/*.integration-spec.ts'],
    testTimeout: 30000,
    setupFiles: ['test/setup-e2e.ts'],
    globalSetup: ['test/global-setup-e2e.ts'],
  },
}));

// `mergeConfig` concatenates `setupFiles`, so the base unit setup would also
// run for e2e. That setup removes `DATABASE_URL` to keep unit tests database-
// free; e2e runs in CI have no `.env` to restore it from, so keep only the e2e
// setup here.
config.test = {
  ...config.test,
  setupFiles: ['test/setup-e2e.ts'],
};

export default config;
