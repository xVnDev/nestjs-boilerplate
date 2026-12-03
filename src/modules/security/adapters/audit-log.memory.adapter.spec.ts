/**
 * @file Unit tests and conformance for the in-memory audit log adapter.
 */

import { describe, expect, it } from 'vitest';
import { createSeededFaker } from '../../../common/fixtures/seeded-faker.js';
import { AuditEvent } from '../domain/audit-event.js';
import { redactAuditMetadata } from '../domain/audit-redaction.js';
import { defineAuditLogConformance } from '../../../../test/conformance/audit-log.conformance.js';
import { AuditLogMemoryAdapter } from './audit-log.memory.adapter.js';

defineAuditLogConformance([
  { name: 'InMemory', create: () => new AuditLogMemoryAdapter() },
]);

describe('AuditLogMemoryAdapter', () => {
  const faker = createSeededFaker(2);

  it('copies events on append so later mutation cannot alter the log', async () => {
    const adapter = new AuditLogMemoryAdapter();
    const event = AuditEvent.create({
      actorId: faker.string.uuid(),
      action: 'auth.login',
      target: 'target-1',
      outcome: 'success',
      ipHash: 'ip-hash',
      userAgentHash: 'ua-hash',
      correlationId: 'corr-1',
      metadata: redactAuditMetadata({ attempts: 1 }),
    });
    await adapter.append(event);
    (event as any).action = 'tampered';
    const stored = await adapter.query();
    expect(stored[0].action).toBe('auth.login');
    expect(stored[0].metadata.attempts).toBe(1);
    expect(Object.isFrozen(stored[0].metadata)).toBe(true);
  });

  it('retains no raw PII or secrets from redacted metadata', async () => {
    const adapter = new AuditLogMemoryAdapter();
    await adapter.append(
      AuditEvent.create({
        actorId: faker.string.uuid(),
        action: 'auth.login',
        target: 'target-1',
        outcome: 'failure',
        ipHash: 'ip-hash',
        userAgentHash: 'ua-hash',
        correlationId: 'corr-1',
        metadata: redactAuditMetadata({
          email: 'user@example.com',
          password: 'hunter2',
          token: 'token-value',
          attempts: 2,
        }),
      }),
    );

    const serialized = JSON.stringify(await adapter.query());
    expect(serialized).not.toContain('user@example.com');
    expect(serialized).not.toContain('hunter2');
    expect(serialized).not.toContain('token-value');
    expect(serialized).toContain('attempts');
  });

  it('has no update, delete or clear path', () => {
    const adapter = new AuditLogMemoryAdapter();
    expect(Object.keys(adapter)).toEqual(['events']);
    expect(Object.getOwnPropertyNames(AuditLogMemoryAdapter.prototype)).toEqual(
      ['constructor', 'append', 'query'],
    );
  });

  it('exposes backwards-compatible aliases', async () => {
    const { InMemoryAuditLogAdapter, MemoryAuditLogAdapter } =
      await import('./audit-log.memory.adapter.js');
    expect(new InMemoryAuditLogAdapter()).toBeInstanceOf(AuditLogMemoryAdapter);
    expect(new MemoryAuditLogAdapter()).toBeInstanceOf(AuditLogMemoryAdapter);
  });
});
