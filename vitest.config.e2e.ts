import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    reporters: [
      'default',
      // Generic execution report for SonarQube (branch analysis).
      ['vitest-sonar-reporter', { outputFile: 'test-results/sonar-e2e.xml' }],
      // JUnit report for the GitHub test annotations on the pull request.
      ['junit', { outputFile: 'test-results/junit-e2e.xml', suiteName: 'e2e', addFileAttribute: true }],
    ],
  },
});
