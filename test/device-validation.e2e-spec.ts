/**
 * @file E2E: device-bound token validation (DeviceValidationGuard).
 */

import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TOKEN_ISSUER } from '../src/modules/shared/ports/tokens.js';
import type { TokenIssuer } from '../src/modules/shared/ports/token-issuer.port.js';
import {
  DEVICE_TOKEN,
  type DeviceTokenPort,
} from '../src/modules/security/domain/ports/device-token.port.js';
import { DeviceFingerprint } from '../src/modules/security/domain/value-objects/device-fingerprint.vo.js';

describe('Device validation (e2e)', () => {
  let app: INestApplication;
  let issuer: TokenIssuer;
  let devices: DeviceTokenPort;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
    issuer = app.get(TOKEN_ISSUER);
    devices = app.get(DEVICE_TOKEN);
  });

  afterAll(async () => {
    await app.close();
  });

  async function tokenFor(userId: string, did?: string): Promise<string> {
    return issuer.issueAccessToken({
      sub: userId,
      userId,
      email: `${userId}@example.com`,
      roles: ['user'],
      ...(did ? { did } : {}),
    });
  }

  async function register(userId: string, deviceId: string): Promise<void> {
    await devices.register({
      userId,
      deviceId,
      fingerprint: DeviceFingerprint.create({
        userAgent: 'e2e-agent',
        ip: '203.0.113.1',
        deviceId,
      }),
    });
  }

  it('valid device request succeeds', async () => {
    await register('user-1', 'device-1');
    const token = await tokenFor('user-1', 'device-1');
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });

  it('stolen token from unknown device returns 401', async () => {
    const token = await tokenFor('user-1', 'never-registered');
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('revoked device returns 401', async () => {
    await register('user-2', 'device-2');
    const token = await tokenFor('user-2', 'device-2');
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    await devices.revoke('user-2', 'device-2');
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('device registered for another user cannot be used', async () => {
    await register('user-3', 'device-3');
    // token claims user-4 but device belongs to user-3
    const token = await tokenFor('user-4', 'device-3');
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(401);
  });

  it('legacy token without did is valid during migration grace window', async () => {
    const token = await tokenFor('legacy-user');
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
  });
});
