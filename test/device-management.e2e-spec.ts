/**
 * @file E2E: self-service device registration / listing / revocation.
 */

import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module.js';
import { TOKEN_ISSUER } from '../src/modules/shared/ports/tokens.js';
import type { TokenIssuer } from '../src/modules/shared/ports/token-issuer.port.js';
import { DEVICE_TOKEN } from '../src/modules/security/domain/ports/device-token.port.js';

describe('Device management (e2e)', () => {
  let app: INestApplication;
  let issuer: TokenIssuer;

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
    // sanity: device port is wired
    expect(app.get(DEVICE_TOKEN)).toBeDefined();
  });

  afterAll(async () => {
    await app.close();
  });

  async function authToken(userId: string, did?: string): Promise<string> {
    return issuer.issueAccessToken({
      sub: userId,
      userId,
      email: `${userId}@example.com`,
      roles: ['user'],
      ...(did ? { did } : {}),
    });
  }

  it('register → list → revoke lifecycle; no raw PII; device scope revocation', async () => {
    const userId = 'dev-user-1';
    const auth = await authToken(userId);

    // register
    const created = await request(app.getHttpServer())
      .post('/me/devices')
      .set('Authorization', `Bearer ${auth}`)
      .set('User-Agent', 'MyRawAgentString')
      .send({ deviceId: 'device-1' })
      .expect(201);
    expect(created.body.id).toBe('device-1');
    expect(created.body.fingerprintHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(created.body)).not.toContain('MyRawAgentString');

    // device-bound token works while active
    const deviceToken = await authToken(userId, 'device-1');
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${deviceToken}`)
      .expect(200);

    // list
    const listed = await request(app.getHttpServer())
      .get('/me/devices')
      .set('Authorization', `Bearer ${auth}`)
      .expect(200);
    expect(listed.body.map((d: any) => d.id)).toContain('device-1');
    expect(JSON.stringify(listed.body)).not.toContain('MyRawAgentString');

    // revoke
    await request(app.getHttpServer())
      .delete('/me/devices/device-1')
      .set('Authorization', `Bearer ${auth}`)
      .expect(200);

    // revoked device token is invalidated (device scope + device check)
    await request(app.getHttpServer())
      .post('/auth/logout')
      .set('Authorization', `Bearer ${deviceToken}`)
      .expect(401);

    // device still listed but revoked
    const after = await request(app.getHttpServer())
      .get('/me/devices')
      .set('Authorization', `Bearer ${auth}`)
      .expect(200);
    const dev = after.body.find((d: any) => d.id === 'device-1');
    expect(dev.revokedAt).not.toBeNull();
  });

  it('a user can only list/revoke their own devices', async () => {
    const alice = await authToken('alice');
    const bob = await authToken('bob');

    await request(app.getHttpServer())
      .post('/me/devices')
      .set('Authorization', `Bearer ${alice}`)
      .send({ deviceId: 'alice-device' })
      .expect(201);

    // bob cannot see alice's device
    const bobList = await request(app.getHttpServer())
      .get('/me/devices')
      .set('Authorization', `Bearer ${bob}`)
      .expect(200);
    expect(bobList.body.map((d: any) => d.id)).not.toContain('alice-device');

    // bob cannot revoke alice's device
    await request(app.getHttpServer())
      .delete('/me/devices/alice-device')
      .set('Authorization', `Bearer ${bob}`)
      .expect(404);

    // alice's device still active
    const aliceList = await request(app.getHttpServer())
      .get('/me/devices')
      .set('Authorization', `Bearer ${alice}`)
      .expect(200);
    expect(
      aliceList.body.find((d: any) => d.id === 'alice-device').revokedAt,
    ).toBeNull();
  });

  it('unauthenticated requests are rejected', async () => {
    await request(app.getHttpServer()).get('/me/devices').expect(401);
    await request(app.getHttpServer()).post('/me/devices').send({}).expect(401);
  });
});
