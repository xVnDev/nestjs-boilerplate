import { describe, expect, it } from 'vitest';
import { MagicLinkTokenMemoryAdapter } from './magic-link-token.memory.adapter.js';

describe('MagicLinkTokenMemoryAdapter', () => {
  it('instantiates', () => {
    expect(new MagicLinkTokenMemoryAdapter()).toBeDefined();
  });
});