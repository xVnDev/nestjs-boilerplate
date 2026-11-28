/**
 * @file Unit tests for the refresh DTO.
 */

import { describe, expect, it } from 'vitest';
import { validate } from 'class-validator';
import { RefreshDto } from './refresh.dto.js';

describe('RefreshDto', () => {
  it('accepts a non-empty refresh token', async () => {
    const dto = new RefreshDto();
    dto.refreshToken = 'refresh-token';
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects an empty refresh token', async () => {
    const dto = new RefreshDto();
    dto.refreshToken = '';
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });
});
