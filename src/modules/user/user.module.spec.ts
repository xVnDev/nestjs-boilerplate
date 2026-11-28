/**
 * @file Unit tests for UserModule wiring.
 */

import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@nestjs/typeorm', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@nestjs/typeorm')>();
  const getRepositoryToken = vi.fn(() => 'USER_REPOSITORY_TOKEN');
  class TypeOrmModule {}
  (TypeOrmModule as any).forRootAsync = vi.fn(() => ({
    module: class MockRootModule {},
    providers: [],
    exports: [],
  }));
  (TypeOrmModule as any).forFeature = vi.fn(() => ({
    module: class MockFeatureModule {},
    providers: [{ provide: 'USER_REPOSITORY_TOKEN', useValue: {} }],
    exports: ['USER_REPOSITORY_TOKEN'],
  }));
  return { ...actual, TypeOrmModule, getRepositoryToken };
});

import { UserModule } from './user.module.js';

describe('UserModule', () => {
  it('compiles with a configured database', async () => {
    vi.stubEnv('DATABASE_URL', 'postgres://localhost:5432/db');
    vi.stubEnv('NODE_ENV', 'production');

    const moduleRef = await Test.createTestingModule({
      imports: [UserModule],
    }).compile();

    expect(moduleRef).toBeDefined();
    vi.unstubAllEnvs();
  });

  it('compiles without a configured database', async () => {
    vi.stubEnv('DATABASE_URL', '');

    const moduleRef = await Test.createTestingModule({
      imports: [UserModule],
    }).compile();

    expect(moduleRef).toBeDefined();
    vi.unstubAllEnvs();
  });
});

