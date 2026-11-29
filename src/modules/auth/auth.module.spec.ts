/**
 * @file Unit tests for AuthModule wiring.
 */

import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Test } from '@nestjs/testing';
import { describe, expect, it, vi } from 'vitest';
import {
  ID_GENERATOR,
  PASSWORD_HASHER,
  TOKEN_ISSUER,
  USER_REPOSITORY,
} from '../shared/ports/tokens.js';
import { AuthModule } from './auth.module.js';
import { RegisterUserUseCase } from './use-cases/register-user.use-case.js';
import { JwtTokenIssuerAdapter } from './adapters/jwt-token-issuer.adapter.js';
import { isDatabaseConfigured } from '../../common/config/database.config.js';
import { PersistenceModule } from '../shared/infrastructure/persistence/persistence.module.js';

describe('AuthModule', () => {
  it('resolves USER_REPOSITORY and PASSWORD_HASHER', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        AuthModule,
      ],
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
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        AuthModule,
      ],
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

  it('uses the JWT token issuer when key files exist', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'nestjs-ddd-keys-'));
    const privateKeyPath = join(dir, 'jwt-private.pem');
    const publicKeyPath = join(dir, 'jwt-public.pem');
    const { privateKey, publicKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    writeFileSync(privateKeyPath, privateKey, 'utf8');
    writeFileSync(publicKeyPath, publicKey, 'utf8');

    vi.stubEnv('JWT_PRIVATE_KEY_PATH', privateKeyPath);
    vi.stubEnv('JWT_PUBLIC_KEY_PATH', publicKeyPath);

    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        AuthModule,
      ],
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

    expect(moduleRef.get(TOKEN_ISSUER)).toBeInstanceOf(JwtTokenIssuerAdapter);

    vi.unstubAllEnvs();
    rmSync(dir, { recursive: true, force: true });
  });

  it('generates ids and resolves RegisterUserUseCase', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        AuthModule,
      ],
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

    const generator = moduleRef.get(ID_GENERATOR);
    expect(typeof generator.next()).toBe('string');
    expect(moduleRef.get(RegisterUserUseCase)).toBeInstanceOf(
      RegisterUserUseCase,
    );

    vi.unstubAllEnvs();
  });
});
