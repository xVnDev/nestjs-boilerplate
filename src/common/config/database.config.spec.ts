/**
 * @file Unit tests for the database config slice.
 */

import {
  ConfigModule as NestConfigModule,
  ConfigService,
} from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { databaseConfig, DATABASE_CONFIG } from './database.config.js';
import type { DatabaseConfig as DatabaseConfigType } from './database.config.js';

describe('databaseConfig', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns typed values', () => {
    vi.stubEnv('DATABASE_URL', 'postgres://user:pass@localhost:5432/db');
    vi.stubEnv('DATABASE_SSL', 'true');
    vi.stubEnv('DATABASE_POOL_SIZE', '5');
    vi.stubEnv('NODE_ENV', 'development');
    const result = databaseConfig() as DatabaseConfigType;
    expect(result.url).toBe('postgres://user:pass@localhost:5432/db');
    expect(result.ssl).toBe(true);
    expect(result.poolSize).toBe(5);
    expect(result.synchronize).toBe(false);
  });

  it('falls back to defaults when optional env is missing', () => {
    vi.stubEnv('DATABASE_URL', 'postgres://localhost:5432/db');
    vi.stubEnv('DATABASE_SSL', '');
    vi.stubEnv('DATABASE_POOL_SIZE', '');
    vi.stubEnv('NODE_ENV', 'test');
    const result = databaseConfig() as DatabaseConfigType;
    expect(result.ssl).toBe(false);
    expect(result.poolSize).toBe(10);
    expect(result.synchronize).toBe(false);
  });

  it('is injectable via as Provider', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://localhost:5432/db');
    vi.stubEnv('NODE_ENV', 'test');
    const moduleRef = await Test.createTestingModule({
      imports: [
        NestConfigModule.forRoot({ load: [databaseConfig], isGlobal: true }),
      ],
    }).compile();
    const configService = moduleRef.get(ConfigService);
    expect(configService.get('database.url')).toBe(
      'postgres://localhost:5432/db',
    );
    expect(configService.get('database.synchronize')).toBe(false);
  });

  it('exposes a database config token', () => {
    expect(DATABASE_CONFIG).toBeDefined();
  });
});
