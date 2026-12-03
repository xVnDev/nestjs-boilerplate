import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config.js';

export default mergeConfig(base, defineConfig({
  test: {
    include: ['test/**/*.e2e-spec.ts', 'test/**/*.integration-spec.ts'],
    testTimeout: 30000,
    setupFiles: ['test/setup-e2e.ts'],
    globalSetup: ['test/global-setup-e2e.ts'],
  },
}));
