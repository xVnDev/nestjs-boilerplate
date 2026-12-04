/**
 * @file End-to-end proof that sensitive flows emit structured, PII-free audit
 * events and that unrelated routes emit nothing.
 */

import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { generateSync } from 'otplib';
import { AuthModule } from '../src/modules/auth/auth.module.js';
import { PersistenceModule } from '../src/modules/shared/infrastructure/persistence/persistence.module.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import {
  PASSWORD_HASHER,
  USER_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { AuditLogMemoryAdapter } from '../src/modules/security/adapters/audit-log.memory.adapter.js';
import { AUDIT_LOG } from '../src/modules/security/domain/ports/audit-log.port.js';
import type { AuditEvent } from '../src/modules/security/domain/audit-event.js';
import { hashAuditIdentifier } from '../src/modules/security/application/audit.emitter.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';
import { createSeededFaker } from '../src/common/fixtures/seeded-faker.js';

const HEX_HASH = /^[a-f0-9]{64}$/;
const JWT_VALUE = /\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/;

describe('Audit emission (e2e)', () => {
  let app: INestApplication;
  const faker = createSeededFaker(808);
  const sensitiveValues = new Set<string>();
  // Keep this suite's audit trail isolated from other e2e files: when a real
  // database is configured, concurrent specs append to the same audit table.
  const auditStore = new AuditLogMemoryAdapter();

  function rememberSensitiveValue(...values: Array<string | undefined>): void {
    for (const value of values) {
      if (value) sensitiveValues.add(value);
    }
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        ...(isDatabaseConfigured() ? [PersistenceModule] : []),
        AuthModule,
      ],
    })
      .overrideProvider(AUDIT_LOG)
      .useValue(auditStore)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  function auditLog(): {
    query: (query?: Record<string, unknown>) => Promise<AuditEvent[]>;
  } {
    return auditStore as any;
  }

  async function seedUser() {
    const email = faker.internet.email().toLowerCase();
    const password = faker.internet.password({ length: 14 });
    const users = app.get(USER_REPOSITORY) as any;
    const hasher = app.get(PASSWORD_HASHER) as any;
    const user = User.createLocal({
      id: faker.string.uuid(),
      sub: Sub.fromLocal(faker.string.uuid()),
      email,
      passwordHash: await hasher.hash(password),
      isActive: true,
      emailVerified: true,
    });
    await users.save(user);
    rememberSensitiveValue(email, password);
    return { email, password, user };
  }

  it('records a successful login with hashed network identifiers', async () => {
    const { email, password, user } = await seedUser();

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);

    const events = await auditLog().query({
      action: 'auth.login',
      actorId: user.id,
    });
    expect(events.length).toBeGreaterThan(0);
    const event = events[events.length - 1];
    expect(event.outcome).toBe('success');
    expect(event.ipHash).toMatch(HEX_HASH);
    expect(event.userAgentHash).toMatch(HEX_HASH);
    expect(JSON.stringify(event)).not.toContain(email);
    expect(JSON.stringify(event)).not.toContain(password);
  });

  it('records a failed login without storing the attempted email', async () => {
    const email = faker.internet.email().toLowerCase();
    const password = 'wrong-password';
    const actorId = hashAuditIdentifier(email);
    rememberSensitiveValue(email, password);

    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(401);

    const events = await auditLog().query({ action: 'auth.login', actorId });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ outcome: 'failure', actorId });
    expect(JSON.stringify(events)).not.toContain(email);
  });

  it('records TOTP enrollment, invalid toggle, successful toggle and recovery-code use', async () => {
    const { email, password, user } = await seedUser();

    const enroll = await request(app.getHttpServer())
      .post('/mfa/totp/enroll')
      .send({ userId: user.id })
      .expect(200);
    const secret = enroll.body.secret as string;
    const recoveryCode = enroll.body.recoveryCodes[0] as string;
    rememberSensitiveValue(secret, recoveryCode);

    await request(app.getHttpServer())
      .post('/mfa/totp/toggle')
      .send({ userId: user.id, token: '000000' })
      .expect(400);

    const token = generateSync({
      secret,
      epoch: Math.floor(Date.now() / 1000),
    });
    await request(app.getHttpServer())
      .post('/mfa/totp/toggle')
      .send({ userId: user.id, token })
      .expect(200);

    const challenge = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    rememberSensitiveValue(challenge.body.challengeToken);

    await request(app.getHttpServer())
      .post('/mfa/recovery/verify')
      .send({ challengeToken: challenge.body.challengeToken, code: 'bad' })
      .expect(400);

    const secondChallenge = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    rememberSensitiveValue(secondChallenge.body.challengeToken);
    const verified = await request(app.getHttpServer())
      .post('/mfa/recovery/verify')
      .send({
        challengeToken: secondChallenge.body.challengeToken,
        code: recoveryCode,
      })
      .expect(200);
    rememberSensitiveValue(
      verified.body.accessToken,
      verified.body.refreshToken,
      verified.body.tokens?.accessToken,
      verified.body.tokens?.refreshToken,
    );

    const enrollEvents = await auditLog().query({
      action: 'security.totp.enroll',
      actorId: user.id,
    });
    expect(enrollEvents).toHaveLength(1);
    expect(enrollEvents[0].outcome).toBe('success');

    const toggleEvents = await auditLog().query({
      action: 'security.totp.toggle',
      actorId: user.id,
    });
    expect(toggleEvents.map((event) => event.outcome)).toEqual([
      'failure',
      'success',
    ]);

    const recoveryEvents = await auditLog().query({
      action: 'security.recovery-code.verify',
      actorId: user.id,
    });
    expect(recoveryEvents.map((event) => event.outcome)).toEqual([
      'failure',
      'success',
    ]);

    const serialized = JSON.stringify([
      ...enrollEvents,
      ...toggleEvents,
      ...recoveryEvents,
    ]);
    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain(recoveryCode);
    expect(serialized).not.toContain(token);
    expect(serialized).not.toContain(email);
  });

  it('emits nothing for an unrelated route', async () => {
    const before = (await auditLog().query()).length;
    await request(app.getHttpServer()).get('/not-an-audited-route').expect(404);
    const after = (await auditLog().query()).length;
    expect(after).toBe(before);
  });

  it('stores no raw emails, passwords, tokens or IPs anywhere', async () => {
    const serialized = JSON.stringify(await auditLog().query());
    // Safe identifiers such as `auth.password.reset` are expected; raw values,
    // credentials and unhashed network identifiers are the actual leak.
    expect(serialized).not.toMatch(/[^\s@"]+@[^\s@"]+\.[^\s@"]+/);
    expect(serialized).not.toMatch(/\b\d{1,3}(?:\.\d{1,3}){3}\b/);
    expect(serialized).not.toMatch(JWT_VALUE);
    expect(serialized).not.toMatch(/\bbearer\s+\S+/i);
    for (const value of sensitiveValues) {
      expect(serialized).not.toContain(value);
    }
  });
});
