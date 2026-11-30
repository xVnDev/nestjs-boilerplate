/**
 * @file Unit tests for the enroll TOTP DTO.
 */

import { describe, expect, it } from 'vitest';
import { validate } from 'class-validator';
import { EnrollTotpDto } from './enroll-totp.dto.js';

describe('EnrollTotpDto', () => {
  it('accepts empty body', async () => {
    const dto = new EnrollTotpDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('accepts string userId', async () => {
    const dto = new EnrollTotpDto();
    dto.userId = 'u1';
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects non-string userId', async () => {
    const dto = new EnrollTotpDto();
    (dto as any).userId = 123;
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});
