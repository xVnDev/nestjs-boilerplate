import type { ConsoleLoggerOptions } from '@nestjs/common';

/**
 * Console logger options.
 *
 * Production emits structured JSON for log collectors (AWS ECS natively ingests
 * JSON logs). Other environments keep colored, timestamped text for readability.
 *
 * `colors` and `timestamp` keep their defaults (`true`) and are overridden by
 * Nest's `ConsoleLogger` when `json` is enabled. Other options are pinned to
 * explicit defaults so the logger behavior is stable and easy to tune.
 *
 * @see https://docs.nestjs.com/techniques/logger
 */
export const loggerConfig = {
  // Log format: JSON in production (ECS), colored text otherwise.
  json: process.env.NODE_ENV === 'production',
  // Default true; overridden to false when JSON logs are enabled.
  colors: true,
  // Default true; overridden to false when JSON logs are enabled.
  timestamp: true,
  // Force console.log/console.error instead of stdout/stderr writes.
  forceConsole: false,
  // Default false when JSON is enabled, false otherwise.
  compact: false,
  // Max array elements to include when formatting (null/Infinity shows all).
  maxArrayLength: 100,
  // Max characters to include when formatting (null/Infinity shows all).
  maxStringLength: 10_000,
  // Sort object keys while formatting.
  sorted: false,
  // Object recursion depth when formatting (null/Infinity recurses fully).
  depth: 5,
  // Include non-enumerable properties/symbols when formatting.
  showHidden: false,
  // Line break length when formatting (Infinity prints a single line).
  breakLength: Infinity,
  // Treat trailing plain objects as structured metadata.
  structuredParams: true,
  // Spread structured params into the root JSON object.
  flattenParams: false,
  // Mask sensitive properties at any depth (case-insensitive).
  redact: [
    'password',
    'passwd',
    'secret',
    'token',
    'hash',
    'authorization',
    'cookie',
    'credential',
    'apiKey',
    'api-key',
    'session',
  ],
} as const satisfies ConsoleLoggerOptions;
