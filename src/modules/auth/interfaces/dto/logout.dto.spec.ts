/**
 * @file Unit tests for the logout DTO.
 */

import { describe, expect, it } from 'vitest';
import { LogoutDto } from './logout.dto.js';

describe('LogoutDto', () => {
  it('can be instantiated', () => {
    expect(new LogoutDto()).toBeInstanceOf(LogoutDto);
  });
});
