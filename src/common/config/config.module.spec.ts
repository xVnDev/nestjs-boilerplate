/**
 * @file Unit tests for the config module.
 */

import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';

describe('ConfigModule', () => {
  it('compiles with valid env', async () => {
    process.env.PORT = '3000';
    process.env.NODE_ENV = 'test';
    process.env.DATABASE_URL = 'postgres://localhost:5432/db';
    process.env.CACHE_REDIS_URL = '';
    process.env.ENCRYPTION_ACTIVE_KID = 'v1';
    process.env.ENCRYPTION_KEYS = JSON.stringify([
      { kid: 'v1', key: Buffer.alloc(32, 1).toString('base64') },
    ]);
    process.env.ENCRYPTION_BLIND_INDEX_KEY = Buffer.alloc(32, 1).toString('base64');
    const { ConfigModule } = await import('./config.module.js');
    const moduleRef = await Test.createTestingModule({
      imports: [ConfigModule],
    }).compile();
    expect(moduleRef).toBeDefined();
  });
});
