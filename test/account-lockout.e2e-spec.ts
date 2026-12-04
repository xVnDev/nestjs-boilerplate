import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { vi } from 'vitest';
import { randomUUID } from 'node:crypto';
import { AppModule } from '../src/app.module.js';
import { DomainExceptionFilter } from '../src/common/filters/domain-exception.filter.js';
import { isDatabaseConfigured } from '../src/common/config/database.config.js';
import { AUDIT_LOG } from '../src/modules/security/domain/ports/audit-log.port.js';
import {
  PASSWORD_HASHER,
  QUEUE,
  USER_REPOSITORY,
} from '../src/modules/shared/ports/tokens.js';
import { User } from '../src/modules/user/domain/entities/user.entity.js';
import { Sub } from '../src/modules/user/domain/value-objects/sub.vo.js';

function uniqueEmail(prefix: string): string {
  return `${prefix}+${Date.now()}-${Math.random().toString(16).slice(2)}@example.com`;
}

describe.skipIf(!isDatabaseConfigured())('account lockout levels (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.LOCKOUT_MAX_FAILED_ATTEMPTS = '2';
    process.env.LOCKOUT_WINDOW_SECONDS = '900';
    process.env.LOCKOUT_LOCK_SECONDS = '2';
    process.env.LOCKOUT_PERMANENT_AFTER_CYCLES = '2';

    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = mod.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    app.useGlobalFilters(new DomainExceptionFilter());
    await app.init();
  });

  afterAll(async () => {
    vi.useRealTimers();
    await app?.close();
  });

  async function seedUser() {
    const email = uniqueEmail('lockout');
    const password = 'StrongPassword123!';
    const users = app.get(USER_REPOSITORY) as any;
    const hasher = app.get(PASSWORD_HASHER) as any;
    const hash = await hasher.hash(password);
    const user = User.createLocal({
      id: randomUUID(),
      sub: Sub.fromLocal(randomUUID()),
      email,
      passwordHash: hash,
      isActive: true,
      emailVerified: true,
    });
    await users.save(user);
    return { email, password, user };
  }

  async function failLogin(email: string, password = 'WrongPassword123!') {
    return request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
  }

  it('temporary lock, during-lock rejection, unlock, escalation to permanent, and audit without PII', async () => {
    const { email, password } = await seedUser();

    const r1 = await failLogin(email);
    expect([401, 400]).toContain(r1.status);
    const r2 = await failLogin(email);
    expect([401, 400, 429]).toContain(r2.status);

    const duringLock = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
    expect([401, 429]).toContain(duringLock.status);
    const bodyText = JSON.stringify(duringLock.body ?? {});
    expect(bodyText).not.toMatch(/temporary|permanent|lockoutLevel/i);

    await new Promise((r) => setTimeout(r, 2100));
    const afterTemp = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
    expect([200, 201, 202]).toContain(afterTemp.status);

    // Escalate to permanent: fail twice, wait, fail twice again
    await failLogin(email);
    await failLogin(email);
    await new Promise((r) => setTimeout(r, 2100));
    await failLogin(email);
    const perm = await failLogin(email);
    expect([401, 400, 429]).toContain(perm.status);

    const lockedPermanent = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
    expect([401, 429]).toContain(lockedPermanent.status);
    expect(JSON.stringify(lockedPermanent.body ?? {})).not.toMatch(
      /temporary|permanent|lockoutLevel/i,
    );

    // Self-unlock via reset token (reuses P08-03 verified self-unlock path)
    const queue = app.get(QUEUE) as any;
    const spy = vi.spyOn(queue, 'enqueue');
    await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(202);
    const token = (
      spy.mock.calls.find((c) => c[0] === 'mail')?.[1] as
        { token?: unknown } | undefined
    )?.token;
    spy.mockRestore();
    expect(token).toBeTruthy();

    await request(app.getHttpServer())
      .post('/auth/unlock')
      .send({ token })
      .expect(200);
    const unlocked = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password });
    expect([200, 201, 202]).toContain(unlocked.status);

    // Audit events emitted and no PII
    const audit = app.get(AUDIT_LOG) as any;
    const events = (await audit.query?.({})) ?? (await audit.query?.()) ?? [];
    const lockEvents = events.filter(
      (e: any) =>
        String(e.action ?? '').includes('login') ||
        String(e.action ?? '').includes('lockout'),
    );
    expect(lockEvents.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(lockEvents);
    expect(serialized).not.toContain(email);
    expect(serialized).not.toContain(password);
  });
});
