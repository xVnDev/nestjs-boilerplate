/**
 * @file Shared E2E harness for self-service auth flows.
 */

// Force in-memory adapters: no external services.
delete process.env.DATABASE_URL;

import { vi } from 'vitest';
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { createSeededFaker } from '../../src/common/fixtures/seeded-faker.js';
import { DomainExceptionFilter } from '../../src/common/filters/index.js';
import {
  QUEUE,
  CLOCK,
  USER_REPOSITORY,
  PASSWORD_HASHER,
  TOKEN_ISSUER,
} from '../../src/modules/shared/ports/tokens.js';
import { seedUserInRepository } from './factories.js';

export interface AuthHarnessOptions {
  seed?: number;
  now?: Date | string;
}

export class AuthE2EHarness {
  public app!: INestApplication;
  public moduleRef: any;
  public faker: any;
  public queue: any;
  public clock: any;
  public clockState: { now: Date };
  public users: any;
  public hasher: any;
  public issuer: any;
  private _started = false;

  public constructor(options: AuthHarnessOptions = {}) {
    this.faker = createSeededFaker(options.seed ?? 1);
    const now =
      options.now instanceof Date
        ? options.now
        : new Date(options.now ?? '2026-01-01T00:00:00.000Z');
    this.clockState = { now };
    this.clock = { now: () => new Date(this.clockState.now) };
    this.queue = {
      enqueue: vi.fn().mockResolvedValue(undefined),
      registerWorker: vi.fn(),
      registerAbandonmentHandler: vi.fn(),
      close: vi.fn().mockResolvedValue(undefined),
    };
  }

  public async start(): Promise<this> {
    if (this._started) return this;
    delete process.env.DATABASE_URL;
    const { AuthModule } = await import('../../src/modules/auth/auth.module.js');
    this.moduleRef = await Test.createTestingModule({
      imports: [AuthModule],
      providers: [{ provide: CLOCK, useValue: this.clock }],
    })
      .overrideProvider(QUEUE)
      .useValue(this.queue)
      .compile();

    this.app = this.moduleRef.createNestApplication();
    this.app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, transform: true }),
    );
    this.app.useGlobalFilters(new DomainExceptionFilter());
    await this.app.init();

    this.users = this.app.get(USER_REPOSITORY);
    this.hasher = this.app.get(PASSWORD_HASHER);
    this.issuer = this.app.get(TOKEN_ISSUER);
    this._started = true;
    return this;
  }

  public async init(): Promise<this> {
    return this.start();
  }

  public async boot(): Promise<this> {
    return this.start();
  }

  public async close(): Promise<void> {
    if (this.app) await this.app.close();
  }

  public advanceClock(ms: number): void {
    this.clockState.now = new Date(this.clockState.now.getTime() + ms);
  }

  public setClock(value: Date | string): void {
    this.clockState.now =
      value instanceof Date ? value : new Date(value);
  }

  public async seedUser(overrides: Record<string, unknown> = {}) {
    return seedUserInRepository(this.users, this.hasher, overrides);
  }

  public async registerUser(payload: Record<string, unknown>) {
    return request(this.app.getHttpServer())
      .post('/auth/register')
      .send(payload);
  }

  public async verifyUser(userOrEmail: any) {
    const email =
      typeof userOrEmail === 'string'
        ? userOrEmail
        : userOrEmail?.email;
    const id =
      typeof userOrEmail === 'string'
        ? null
        : userOrEmail?.id ?? userOrEmail?.user?.id;
    let user = null;
    if (id) user = await this.users.findById(id);
    if (!user && email) user = await this.users.findByEmail(email);
    if (user) {
      user.emailVerified = true;
      await this.users.save(user);
    }
    return user;
  }

  public async login(email: string, password: string) {
    const res = await request(this.app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(200);
    return res.body;
  }

  public async issueTokens(email: string, password: string) {
    return this.login(email, password);
  }

  public async requestPasswordReset(email: string) {
    const enqueueSpy = vi.spyOn(this.queue, 'enqueue');
    await request(this.app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email })
      .expect(202);
    const call = enqueueSpy.mock.calls.find((c: any) => c[0] === 'mail');
    const token = (call?.[1] as any)?.token;
    enqueueSpy.mockRestore();
    return token;
  }

  public async resetPassword(token: string, newPassword: string) {
    return request(this.app.getHttpServer())
      .post('/auth/reset-password')
      .send({ token, newPassword });
  }

  public async changePassword(
    token: string,
    currentPassword: string,
    newPassword: string,
  ) {
    return request(this.app.getHttpServer())
      .post('/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword, newPassword });
  }
}

export async function createAuthE2EHarness(
  options: AuthHarnessOptions = {},
): Promise<AuthE2EHarness> {
  const harness = new AuthE2EHarness(options);
  await harness.start();
  return harness;
}

export const createHarness = createAuthE2EHarness;
export default createAuthE2EHarness;
