import { defineConfig, mergeConfig } from 'vitest/config';
import base from './vitest.config.js';

export default mergeConfig(base, defineConfig({
  test: {
    include: [
      'src/**/*.spec.ts',
      'scripts/**/*.spec.ts',
      'docs/**/*.spec.ts',
    ],
  },
}));
