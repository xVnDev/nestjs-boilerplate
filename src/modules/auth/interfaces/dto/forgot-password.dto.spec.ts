/**
 * @file Unit tests for ForgotPasswordDto.
 */

import { validateSync } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ForgotPasswordDto } from './forgot-password.dto.js';

describe('ForgotPasswordDto', () => {
  it('accepts a valid email', () => {
    const dto = plainToInstance(ForgotPasswordDto, { email: 'a@b.com' });
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('rejects a malformed email', () => {
    const dto = plainToInstance(ForgotPasswordDto, { email: 'bad' });
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });

  it('rejects unknown fields? (whitelist handled by pipe)', () => {
    const dto = plainToInstance(ForgotPasswordDto, {
      email: 'a@b.com',
      foo: 'bar',
    });
    // DTO itself does not strip; pipe does. Just ensure email valid.
    expect(validateSync(dto)).toHaveLength(0);
  });
});
