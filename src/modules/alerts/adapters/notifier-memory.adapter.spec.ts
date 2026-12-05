/**
 * @file Conformance spec for memory notifier adapter.
 */

import { describe } from 'vitest';
import { NotifierMemoryAdapter } from './notifier-memory.adapter.js';
import { runNotifierConformance } from './notifier.conformance-harness.js';

describe('NotifierMemoryAdapter conformance', () => {
  runNotifierConformance('memory', {
    create: () => new NotifierMemoryAdapter(),
  });
});
