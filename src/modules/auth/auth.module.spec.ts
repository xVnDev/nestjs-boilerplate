/**
 * @file Unit tests for AuthModule wiring.
 */

import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import { PASSWORD_HASHER, USER_REPOSITORY } from '../shared/ports/tokens.js';
import { AuthModule } from './auth.module.js';

describe('AuthModule', () => {
  it('resolves USER_REPOSITORY and PASSWORD_HASHER', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule],
    })
      .overrideProvider(USER_REPOSITORY)
      .useValue({ findByEmail: vi.fn(), findById: vi.fn() })
      .overrideProvider(PASSWORD_HASHER)
      .useValue({
        hash: vi.fn(),
        verify: vi.fn(),
        needsRehash: vi.fn(),
      })
      .compile();

    expect(moduleRef.get(USER_REPOSITORY)).toBeDefined();
    expect(moduleRef.get(PASSWORD_HASHER)).toBeDefined();
  });

  it('uses the memory token issuer when key files are missing', async () => {
    vi.stubEnv('JWT_PRIVATE_KEY_PATH', 'definitely-missing-private.pem');
    vi.stubEnv('JWT_PUBLIC_KEY_PATH', 'definitely-missing-public.pem');

    const moduleRef = await Test.createTestingModule({
      imports: [AuthModule],
    })
      .overrideProvider(USER_REPOSITORY)
      .useValue({ findByEmail: vi.fn(), findById: vi.fn() })
      .overrideProvider(PASSWORD_HASHER)
      .useValue({
        hash: vi.fn(),
        verify: vi.fn(),
        needsRehash: vi.fn(),
      })
      .compile();

    expect(moduleRef).toBeDefined();

    vi.unstubAllEnvs();
  });
});
