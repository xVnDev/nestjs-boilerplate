/**
 * @file Audit log port conformance suite.
 *
 * One shared spec body is executed unchanged against every adapter, including
 * the in-memory fallback and the append-only Postgres adapter.
 */

import { expect, it } from 'vitest';
import { definePortConformance } from '../../src/modules/shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../src/modules/shared/testing/conformance.js';
import { AuditEvent } from '../../src/modules/security/domain/audit-event.js';
import { redactAuditMetadata } from '../../src/modules/security/domain/audit-redaction.js';
import type { AuditLogPort } from '../../src/modules/security/domain/ports/audit-log.port.js';

function event(
  overrides: Partial<Parameters<typeof AuditEvent.create>[0]> = {},
) {
  return AuditEvent.create({
    actorId: 'user-1',
    action: 'auth.login',
    target: 'user-1',
    outcome: 'success',
    ipHash: 'ip-hash',
    userAgentHash: 'ua-hash',
    correlationId: 'corr-1',
    metadata: redactAuditMetadata({ attempts: 1 }),
    ...overrides,
  });
}

/**
 * Registers the shared conformance suite for the supplied adapters.
 *
 * @param adapters - Named adapter factories producing fresh instances.
 */
export function defineAuditLogConformance(
  adapters: ReadonlyArray<PortAdapterEntry<AuditLogPort>>,
): void {
  definePortConformance<AuditLogPort>('AuditLog', adapters, (getAdapter) => {
    it('appends an event and returns it from a query', async () => {
      const adapter = getAdapter();
      const appended = event();
      await adapter.append(appended);
      const found = await adapter.query();
      expect(found).toHaveLength(1);
      expect(found[0]).toMatchObject({
        actorId: 'user-1',
        action: 'auth.login',
        outcome: 'success',
        ipHash: 'ip-hash',
        userAgentHash: 'ua-hash',
      });
    });

    it('queries by actor and by action', async () => {
      const adapter = getAdapter();
      await adapter.append(event({ actorId: 'u1', action: 'auth.login' }));
      await adapter.append(event({ actorId: 'u2', action: 'auth.logout' }));
      expect(
        (await adapter.query({ actorId: 'u1' })).map((e) => e.action),
      ).toEqual(['auth.login']);
      expect(
        (await adapter.query({ action: 'auth.logout' })).map((e) => e.actorId),
      ).toEqual(['u2']);
    });

    it('honours the limit filter', async () => {
      const adapter = getAdapter();
      await adapter.append(event({ correlationId: 'first' }));
      await adapter.append(event({ correlationId: 'second' }));
      expect(await adapter.query({ limit: 1 })).toHaveLength(1);
    });

    it('returns an empty list for an unknown actor', async () => {
      const adapter = getAdapter();
      await adapter.append(event());
      expect(await adapter.query({ actorId: 'nobody' })).toEqual([]);
    });

    it('keeps stored events immutable and PII-free', async () => {
      const adapter = getAdapter();
      const appended = event({
        metadata: redactAuditMetadata({
          password: 'hunter2',
          email: 'user@example.com',
          ip: '203.0.113.9',
          attempts: 2,
        }),
      });
      await adapter.append(appended);
      (appended as any).action = 'tampered';
      const stored = JSON.stringify(await adapter.query());
      expect(stored).not.toContain('hunter2');
      expect(stored).not.toContain('user@example.com');
      expect(stored).not.toContain('203.0.113.9');
      expect(stored).toContain('auth.login');
      expect(stored).not.toContain('tampered');
      expect(Object.isFrozen(appended.metadata)).toBe(true);
    });
  });
}

export const defineAuditLogPortConformance = defineAuditLogConformance;
