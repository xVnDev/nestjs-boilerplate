/**
 * @file E2E: alert routing on hardening event (no PII).
 */

import { Controller, Get, INestApplication, Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { faker } from '@faker-js/faker';
import { AlertRouter } from '../src/modules/alerts/application/alert-router.js';
import { NotifierMemoryAdapter } from '../src/modules/alerts/adapters/notifier-memory.adapter.js';

const emailSend = vi
  .fn()
  .mockResolvedValue({ ok: true, channel: 'email', id: 'job-1' });

@Controller('alerts-test')
class AlertsTestController {
  constructor(
    private readonly router: AlertRouter,
    private readonly memory: NotifierMemoryAdapter,
  ) {}

  @Get('breaker-open')
  async breakerOpen() {
    // Simulated hardening event (breaker trip) — no PII.
    await this.router.notify({
      type: 'breaker.open',
      title: 'Circuit breaker opened',
      body: 'Breaker state changed to OPEN for key http:GET:/health',
      dedupeKey: 'breaker.open:http:GET:/health',
    });
    return {
      fallbackCount: this.memory.messages.length,
      fallbackMessages: this.memory.messages,
      emailCalls: emailSend.mock.calls.length,
    };
  }
}

@Module({
  controllers: [AlertsTestController],
  providers: [
    NotifierMemoryAdapter,
    {
      provide: AlertRouter,
      useFactory: (memory: NotifierMemoryAdapter) =>
        new AlertRouter({
          notifiers: { email: { send: emailSend } },
          fallback: memory,
          config: {
            enabled: true,
            channels: ['email'],
            dedupeWindowMs: 60000,
            severityByEvent: { 'breaker.open': 'critical', default: 'info' },
            emailLocale: 'en',
          },
          now: () => 1000,
        }),
      inject: [NotifierMemoryAdapter],
    },
  ],
})
class AlertsTestModule {}

describe('alerts routing (e2e)', () => {
  let app: INestApplication;
  const piiEmail = faker.internet.email();
  const piiPassword = faker.internet.password();
  const piiToken = faker.string.alphanumeric(32);

  beforeAll(async () => {
    emailSend.mockClear();
    const moduleRef = await Test.createTestingModule({
      imports: [AlertsTestModule],
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('delivers one alert for breaker-open event with no PII', async () => {
    const server = app.getHttpServer();
    const res = await request(server)
      .get('/alerts-test/breaker-open')
      .expect(200);

    expect(res.body.emailCalls).toBe(1);
    expect(res.body.fallbackCount).toBe(0);

    // trigger again to prove dedupe (same now() window)
    const res2 = await request(server)
      .get('/alerts-test/breaker-open')
      .expect(200);
    expect(res2.body.emailCalls).toBe(1);
    expect(res2.body.fallbackCount).toBe(0);

    const sentPayload = JSON.stringify(emailSend.mock.calls[0]?.[0] ?? {});
    expect(sentPayload).not.toContain(piiEmail);
    expect(sentPayload).not.toContain(piiPassword);
    expect(sentPayload).not.toContain(piiToken);
    expect(sentPayload.toLowerCase()).not.toContain('password');
    expect(sentPayload.toLowerCase()).not.toContain('authorization');
    expect(sentPayload).not.toMatch(
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/,
    );
  });
});
