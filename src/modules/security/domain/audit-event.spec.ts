/**
 * @file Unit tests for the audit event model and redaction rules.
 */

import { describe, expect, it } from 'vitest';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { AuditEvent } from './audit-event.js';
import { REDACTED, redactAuditMetadata } from './audit-redaction.js';
import { AUDIT_LOG, type AuditLogPort } from './ports/audit-log.port.js';

const faker = createSeededFaker(1);

function eventInput() {
  return {
    actorId: faker.string.uuid(),
    action: 'auth.login',
    target: faker.string.uuid(),
    outcome: 'success' as const,
    ipHash: faker.string.hexadecimal({ length: 16 }),
    userAgentHash: faker.string.hexadecimal({ length: 16 }),
    correlationId: faker.string.uuid(),
    metadata: { attempts: 1 },
  };
}

describe('AuditEvent', () => {
  it('carries structured fields and a frozen metadata copy', () => {
    const input = eventInput();
    const event = AuditEvent.create(input);
    expect(event).toMatchObject({
      actorId: input.actorId,
      action: 'auth.login',
      target: input.target,
      outcome: 'success',
      ipHash: input.ipHash,
      userAgentHash: input.userAgentHash,
      correlationId: input.correlationId,
      metadata: { attempts: 1 },
    });
    expect(event.occurredAt).toBeInstanceOf(Date);
    expect(Object.isFrozen(event.metadata)).toBe(true);
    (input.metadata as Record<string, unknown>).attempts = 99;
    expect(event.metadata.attempts).toBe(1);
  });

  it('preserves an explicit occurredAt', () => {
    const occurredAt = new Date('2026-01-02T03:04:05.000Z');
    const event = new AuditEvent({ ...eventInput(), occurredAt });
    expect(event.occurredAt).toBe(occurredAt);
  });

  it('defaults metadata to an empty frozen object', () => {
    const event = new AuditEvent({ ...eventInput(), metadata: undefined });
    expect(event.metadata).toEqual({});
    expect(Object.isFrozen(event.metadata)).toBe(true);
  });
});

describe('redactAuditMetadata', () => {
  it('removes password, token, code, secret and authorization keys', () => {
    const result = redactAuditMetadata({
      password: 'hunter2',
      newPassword: 'hunter2',
      token: 'jwt.value',
      accessToken: 'jwt.value',
      code: '123456',
      otp: '123456',
      secret: 'raw-key',
      authorization: 'Bearer jwt.value',
      cookie: 'sid=abc',
      apiKey: 'abc',
      privateKey: 'pem',
      publicKey: 'pem',
      recoveryCode: 'abc-def',
      refresh_token: 'jwt.value',
    });
    expect(Object.values(result)).toEqual(Array(14).fill(REDACTED));
  });

  it('removes emails and raw IPs even under safe-looking keys', () => {
    const result = redactAuditMetadata({
      note: 'signed in as user@example.com',
      remote: '203.0.113.42',
      from: '2001:db8:85a3::8a2e:370:7334',
      attempts: 3,
      scope: 'device',
      active: true,
      retries: null,
    });
    expect(result).toEqual({
      note: REDACTED,
      remote: REDACTED,
      from: REDACTED,
      attempts: 3,
      scope: 'device',
      active: true,
      retries: null,
    });
  });

  it('redacts nested objects and arrays recursively', () => {
    const original = {
      context: {
        password: 'hunter2',
        labels: ['safe-label', 'user@example.com', 7, null],
      },
      events: [{ token: 'abc' }, 'plain'],
    };
    const result = redactAuditMetadata(original);
    expect(result).toEqual({
      context: {
        password: REDACTED,
        labels: ['safe-label', REDACTED, 7, null],
      },
      events: [{ token: REDACTED }, 'plain'],
    });
    expect(original.context.password).toBe('hunter2');
  });

  it('handles omitted metadata', () => {
    expect(redactAuditMetadata()).toEqual({});
  });

  it('does not redact malformed email/ip-like strings', () => {
    const result = redactAuditMetadata({
      dottedQuadMissingTail: '1.2.3.',
      dottedQuadNonDigitTail: '1.2.3.x',
      doubleAt: 'user@@example.com',
      atStart: '@example.com',
    });

    expect(result).toEqual({
      dottedQuadMissingTail: '1.2.3.',
      dottedQuadNonDigitTail: '1.2.3.x',
      doubleAt: 'user@@example.com',
      atStart: '@example.com',
    });
  });
});

describe('AUDIT_LOG', () => {
  it('is a stable symbol token for the audit port', () => {
    expect(Symbol.keyFor(AUDIT_LOG)).toBe('AUDIT_LOG');
    const port: AuditLogPort = {
      append: async () => undefined,
      query: async () => [],
    };
    expect(port).toBeDefined();
  });
});
