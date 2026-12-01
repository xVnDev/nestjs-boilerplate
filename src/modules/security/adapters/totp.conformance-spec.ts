/**
 * @file TOTP port conformance spec.
 */

import { expect, it, vi } from 'vitest';
import { generateSync } from 'otplib';
import { definePortConformance } from '../../shared/testing/conformance.js';
import type { PortAdapterEntry } from '../../shared/testing/conformance.js';
import type { TotpPort } from '../domain/ports/totp.port.js';
import { TotpOtplibAdapter } from './totp.otplib.adapter.js';
import { TotpMemoryAdapter } from './totp.memory.adapter.js';

export function defineTotpConformance(
  adapters: ReadonlyArray<PortAdapterEntry<TotpPort>>,
): void {
  definePortConformance<TotpPort>('Totp', adapters, (getAdapter) => {
    it('generates a base32 secret', () => {
      const adapter = getAdapter();
      const secret = adapter.generateSecret();
      expect(typeof secret).toBe('string');
      expect(secret.length).toBeGreaterThanOrEqual(16);
      expect(/^[A-Z2-7]+=*$/i.test(secret)).toBe(true);
    });

    it('builds a deterministic otpauth URI', () => {
      const adapter = getAdapter();
      const secret = adapter.generateSecret();
      const uri = adapter.buildUri({
        issuer: 'nestjs-ddd',
        label: 'user@example.test',
        secret,
      });
      expect(uri).toMatch(/^otpauth:\/\/totp\//);
      expect(uri).toContain('secret=');
      expect(uri).toContain(encodeURIComponent('nestjs-ddd'));
    });

    it('verifies a valid current code', async () => {
      const adapter = getAdapter();
      const secret = adapter.generateSecret();
      const code = generateSync({
        secret,
        epoch: Math.floor(Date.now() / 1000),
      });
      expect(await adapter.verify(code, secret)).toBe(true);
    });

    it('rejects an invalid code', async () => {
      const adapter = getAdapter();
      const secret = adapter.generateSecret();
      expect(await adapter.verify('000000', secret)).toBe(false);
    });

    it('rejects malformed tokens', async () => {
      const adapter = getAdapter();
      const secret = adapter.generateSecret();
      expect(await adapter.verify('', secret)).toBe(false);
      expect(await adapter.verify('abcdef', secret)).toBe(false);
    });

    it('tolerates one step within the window', async () => {
      vi.useFakeTimers();
      const adapter = getAdapter();
      const secret = adapter.generateSecret();
      const now = Date.now();
      const code = generateSync({ secret, epoch: Math.floor(now / 1000) });
      vi.advanceTimersByTime(30_000);
      expect(await adapter.verify(code, secret)).toBe(true);
      vi.useRealTimers();
    });

    it('rejects outside window when window is 0', async () => {
      vi.useFakeTimers();
      const adapter = getAdapter();
      const secret = adapter.generateSecret();
      const now = Date.now();
      const code = generateSync({ secret, epoch: Math.floor(now / 1000) });
      vi.advanceTimersByTime(30_000);
      expect(await adapter.verify(code, secret, { window: 0 })).toBe(false);
      vi.useRealTimers();
    });
  });
}

export const defineTotpPortConformance = defineTotpConformance;
export const runTotpConformance = defineTotpConformance;

defineTotpConformance([
  {
    name: 'Otplib',
    create: () => new TotpOtplibAdapter(1),
  },
  {
    name: 'Memory',
    create: () => new TotpMemoryAdapter(1),
  },
]);
