import { describe, expect, it, vi } from 'vitest';
import { BadRequestException } from '@nestjs/common';
import { LocalStrategy } from './local.strategy.js';

describe('LocalStrategy malformed coverage', () => {
  it('throws BadRequestException for malformed credentials', async () => {
    const users = { findByEmail: vi.fn() } as any;
    const hasher = { verify: vi.fn() } as any;
    const strategy = new LocalStrategy(users, hasher);

    await expect(strategy.validate('', 'password')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      strategy.validate('user@example.com', ''),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
