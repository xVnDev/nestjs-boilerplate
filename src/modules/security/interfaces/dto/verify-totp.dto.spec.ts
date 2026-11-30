/**
 * @file Unit tests for the verify TOTP DTO.
 */

import { describe, expect, it } from 'vitest';
import { validate } from 'class-validator';
import { VerifyTotpDto } from './verify-totp.dto.js';

describe('VerifyTotpDto', () => {
  it('accepts empty body', async () => {
    const dto = new VerifyTotpDto();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('accepts string fields', async () => {
    const dto = new VerifyTotpDto();
    dto.challenge = 'c';
    dto.challengeToken = 'ct';
    dto.mfaToken = 'm';
    dto.token = '123456';
    dto.code = '123456';
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects non-string code', async () => {
    const dto = new VerifyTotpDto();
    (dto as any).code = 123;
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});
