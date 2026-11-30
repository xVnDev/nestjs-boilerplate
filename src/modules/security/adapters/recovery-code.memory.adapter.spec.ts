import { describe, expect, it } from 'vitest';
import { RecoveryCodeMemoryAdapter } from './recovery-code.memory.adapter.js';

describe('RecoveryCodeMemoryAdapter', () => {
  it('instantiates', () => {
    expect(new RecoveryCodeMemoryAdapter()).toBeDefined();
  });
});