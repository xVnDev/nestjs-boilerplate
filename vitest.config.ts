import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    reporters: [
      'default',
      // Generic execution report for SonarQube (branch analysis).
      ['vitest-sonar-reporter', { outputFile: 'test-results/sonar-unit.xml' }],
      // JUnit report for the GitHub test annotations on the pull request.
      ['junit', { outputFile: 'test-results/junit-unit.xml', suiteName: 'unit', addFileAttribute: true }],
    ],
    coverage: {
      provider: 'v8',
      // `lcov` is what SonarQube reads (sonar.javascript.lcov.reportPaths).
      reporter: ['text', 'lcov'],
      reportsDirectory: './coverage',
      thresholds: {
        statements: 100,
        branches: 80,
        functions: 100,
        lines: 100,
      },
    },
  },
});
