import { describe, expect, it } from 'vitest';
import { OtpMemoryAdapter } from './otp.memory.adapter.js';

describe('OtpMemoryAdapter', () => {
  it('instantiates', () => {
    expect(new OtpMemoryAdapter()).toBeDefined();
  });
});