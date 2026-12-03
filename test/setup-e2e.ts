// e2e setup
//
// Load the same `.env` the application uses so every spec (including ones that
// never import `ConfigModule`) sees a consistent `DATABASE_URL`. `.env` is
// optional: CI injects real environment variables instead.
try {
  process.loadEnvFile();
} catch {
  // No `.env` file in this environment.
}

// E2E always runs as `test`, regardless of what `.env` says.
process.env.NODE_ENV = 'test';

// The global sliding-window guard would otherwise throttle unrelated suites
// that issue more than the default number of requests from the same test IP.
// Specs that exercise the guard override these values before booting the app.
process.env.RATE_LIMIT_SLIDING_MAX = '10000';

export {};
