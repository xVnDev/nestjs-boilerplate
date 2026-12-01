/**
 * @file OTP notifier port conformance spec.
 */

import { it } from 'vitest';
import { definePortConformance } from '../../shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../shared/testing/conformance.js';
import type { OtpNotifierPort } from '../domain/ports/otp-notifier.port.js';
import { OtpPurpose } from '../domain/value-objects/otp-challenge.vo.js';
import { OtpNotifierMemoryAdapter } from './otp-notifier.memory.adapter.js';
import { OtpNotifierMailAdapter } from './otp-notifier.mail.adapter.js';

export function defineOtpNotifierConformance(
  adapters: ReadonlyArray<PortAdapterEntry<OtpNotifierPort>>,
): void {
  definePortConformance<OtpNotifierPort>(
    'OtpNotifier',
    adapters,
    (getAdapter) => {
      it('sends a notification', async () => {
        const adapter = getAdapter();
        await adapter.send('user@example.test', '123456', OtpPurpose.Login);
        // no throw
      });
    },
  );
}

export const defineOtpNotifierPortConformance = defineOtpNotifierConformance;
export const runOtpNotifierConformance = defineOtpNotifierConformance;

defineOtpNotifierConformance([
  {
    name: 'Memory',
    create: () => new OtpNotifierMemoryAdapter(),
  },
  {
    name: 'Mail',
    create: () => {
      const mail = {
        send: async () => undefined,
      };
      return new OtpNotifierMailAdapter(mail as any);
    },
  },
]);
