import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    // DB-backed suites clear the same tables between tests, so parallel files
    // deadlock on Postgres. Run the files one after another instead.
    fileParallelism: false,
    // E2E fixtures use well-known passphrases that HIBP flags as breached; the
    // real breach lookup would reject them. `security.e2e-spec.ts` overrides
    // this with a fake lookup for its own breach assertions.
    env: { AUTH_PASSWORD_BREACH_CHECK: 'false' },
    include: ['**/*.e2e-spec.ts'],
    reporters: [
      'default',
      // Generic execution report for SonarQube (branch analysis).
      ['vitest-sonar-reporter', { outputFile: 'test-results/sonar-e2e.xml' }],
      // JUnit report for the GitHub test annotations on the pull request.
      [
        'junit',
        {
          outputFile: 'test-results/junit-e2e.xml',
          suiteName: 'e2e',
          addFileAttribute: true,
        },
      ],
    ],
  },
});
