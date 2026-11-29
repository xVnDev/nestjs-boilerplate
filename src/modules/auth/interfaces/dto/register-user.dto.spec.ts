/**
 * @file Unit tests for the registration DTO.
 */

import { describe, expect, it } from 'vitest';
import { validateSync } from 'class-validator';
import { RegisterUserDto } from './register-user.dto.js';

describe('RegisterUserDto', () => {
  it('accepts a valid payload', () => {
    const dto = new RegisterUserDto();
    dto.email = 'user@example.com';
    dto.password = 'password123';
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('rejects a malformed email', () => {
    const dto = new RegisterUserDto();
    dto.email = 'not-an-email';
    dto.password = 'password123';
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });

  it('rejects a short password', () => {
    const dto = new RegisterUserDto();
    dto.email = 'user@example.com';
    dto.password = 'short';
    expect(validateSync(dto).length).toBeGreaterThan(0);
  });
});
