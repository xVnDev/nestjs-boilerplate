/**
 * @file OTP port conformance spec.
 */

import { expect, it } from 'vitest';
import { definePortConformance } from '../../shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../shared/testing/conformance.js';
import type { OtpPort } from '../domain/ports/otp.port.js';
import { OtpMemoryAdapter } from './otp.memory.adapter.js';
import { OtpRedisAdapter } from './otp.redis.adapter.js';
import Keyv from 'keyv';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';

export function defineOtpConformance(
  adapters: ReadonlyArray<PortAdapterEntry<OtpPort>>,
): void {
  definePortConformance<OtpPort>('Otp', adapters, (getAdapter) => {
    it('issues a code', async () => {
      const adapter = getAdapter();
      const code = await adapter.issue('user@example.test', OtpPurpose.Login);
      expect(typeof code).toBe('string');
      expect(code.length).toBeGreaterThan(0);
    });

    it('verifies the issued code', async () => {
      const adapter = getAdapter();
      const code = await adapter.issue('user@example.test', OtpPurpose.Login);
      expect(
        await adapter.verify(code, 'user@example.test', OtpPurpose.Login),
      ).toBe(true);
    });

    it('rejects an invalid code', async () => {
      const adapter = getAdapter();
      await adapter.issue('user@example.test', OtpPurpose.Login);
      expect(
        await adapter.verify('000000', 'user@example.test', OtpPurpose.Login),
      ).toBe(false);
    });

    it('invalidates prior codes on re-issue', async () => {
      const adapter = getAdapter();
      const first = await adapter.issue('user2@example.test', OtpPurpose.Login);
      await adapter.issue('user2@example.test', OtpPurpose.Login);
      expect(
        await adapter.verify(first, 'user2@example.test', OtpPurpose.Login),
      ).toBe(false);
    });
  });
}

export const defineOtpPortConformance = defineOtpConformance;
export const runOtpConformance = defineOtpConformance;

defineOtpConformance([
  {
    name: 'Memory',
    create: () => new OtpMemoryAdapter(),
  },
  {
    name: 'Redis',
    create: () => new OtpRedisAdapter(new Keyv()),
  },
]);
