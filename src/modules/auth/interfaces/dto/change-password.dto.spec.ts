/**
 * @file Unit tests for ChangePasswordDto.
 */

import { validateSync } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ChangePasswordDto } from './change-password.dto.js';

describe('ChangePasswordDto', () => {
  it('accepts valid current and new passwords', () => {
    const dto = plainToInstance(ChangePasswordDto, {
      currentPassword: 'OldPassword123!',
      newPassword: 'NewPassword123!',
    });
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('requires currentPassword', () => {
    const dto = plainToInstance(ChangePasswordDto, {
      newPassword: 'NewPassword123!',
    });
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });

  it('requires newPassword', () => {
    const dto = plainToInstance(ChangePasswordDto, {
      currentPassword: 'OldPassword123!',
    });
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });

  it('rejects a weak newPassword', () => {
    const dto = plainToInstance(ChangePasswordDto, {
      currentPassword: 'OldPassword123!',
      newPassword: 'short',
    });
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });
});
