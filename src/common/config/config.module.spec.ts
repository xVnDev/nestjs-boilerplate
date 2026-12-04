/**
 * @file Unit tests for the config module.
 */

import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';

describe('ConfigModule', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('compiles with valid env', async () => {
    vi.stubEnv('PORT', '3000');
    vi.stubEnv('NODE_ENV', 'test');
    vi.stubEnv('DATABASE_URL', 'postgres://localhost:5432/db');
    vi.stubEnv('CACHE_REDIS_URL', '');
    vi.stubEnv('ENCRYPTION_ACTIVE_KID', 'v1');
    vi.stubEnv(
      'ENCRYPTION_KEYS',
      JSON.stringify([
        { kid: 'v1', key: Buffer.alloc(32, 1).toString('base64') },
      ]),
    );
    vi.stubEnv(
      'ENCRYPTION_BLIND_INDEX_KEY',
      Buffer.alloc(32, 1).toString('base64'),
    );
    const { ConfigModule } = await import('./config.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule],
    }).compile();
    expect(moduleRef).toBeDefined();
  });
});
