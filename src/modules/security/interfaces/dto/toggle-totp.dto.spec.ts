/**
 * @file Unit tests for the toggle TOTP DTO.
 */

import { describe, expect, it } from 'vitest';
import { validate } from 'class-validator';
import { ToggleTotpDto } from './toggle-totp.dto.js';

describe('ToggleTotpDto', () => {
  it('accepts empty body', async () => {
    const dto = new ToggleTotpDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('accepts string fields', async () => {
    const dto = new ToggleTotpDto();
    dto.userId = 'u1';
    dto.token = '123456';
    dto.code = '123456';
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects non-string token', async () => {
    const dto = new ToggleTotpDto();
    (dto as any).token = 123;
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});
