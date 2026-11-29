/**
 * @file Unit tests for ResetPasswordDto.
 */

import { validateSync } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ResetPasswordDto } from './reset-password.dto.js';

describe('ResetPasswordDto', () => {
  it('accepts a valid token and password', () => {
    const dto = plainToInstance(ResetPasswordDto, {
      token: 'abc',
      newPassword: 'Password123!',
    });
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('rejects an empty token', () => {
    const dto = plainToInstance(ResetPasswordDto, {
      token: '',
      newPassword: 'Password123!',
    });
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });

  it('rejects a weak password', () => {
    const dto = plainToInstance(ResetPasswordDto, {
      token: 'abc',
      newPassword: 'short',
    });
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });
});
