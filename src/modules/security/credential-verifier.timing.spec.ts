/**
 * @file Timing parity measurement for CredentialVerifier.
 */

import { describe, expect, it } from 'vitest';
import { performance } from 'node:perf_hooks';
import { createSeededFaker } from '../../common/fixtures/seeded-faker.js';
import { Argon2PasswordHasherAdapter } from '../user/infrastructure/adapters/argon2-password-hasher.adapter.js';
import { CredentialVerifier } from './domain/credential-verifier.js';
import { securityConfig } from '../../common/config/security.config.js';

describe('credential-verifier timing', () => {
  it('keeps known and unknown verification medians within tolerance', async () => {
    const cfg = securityConfig() as any;
    const samples = Math.max(
      3,
      Number(cfg.timingSampleSize ?? cfg.timingSamples ?? 5),
    );
    const tolerance = Number(
      cfg.timingToleranceMs ?? cfg.timingTolerance ?? 100,
    );
    const hasher = new Argon2PasswordHasherAdapter();
    const dummy = (cfg.dummyHash as string) || undefined;
    const verifier = new CredentialVerifier(hasher, dummy);
    const knownDigest = await hasher.hash('known-password');
    const faker = createSeededFaker(1);

    const knownTimes: number[] = [];
    const unknownTimes: number[] = [];
    for (let i = 0; i < samples; i++) {
      const candidate = faker.internet.password();
      const t0 = performance.now();
      await verifier.verify(candidate, knownDigest);
      knownTimes.push(performance.now() - t0);

      const t1 = performance.now();
      await verifier.verify(candidate, null);
      unknownTimes.push(performance.now() - t1);
    }

    const median = (arr: number[]) => {
      const sorted = [...arr].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      return sorted.length % 2 === 0
        ? (sorted[mid - 1] + sorted[mid]) / 2
        : sorted[mid];
    };

    const diff = Math.abs(median(knownTimes) - median(unknownTimes));
    expect(diff).toBeLessThanOrEqual(tolerance);
  }, 60000);

  it('resolves wrong passwords and unknown users to false', async () => {
    const hasher = new Argon2PasswordHasherAdapter();
    const verifier = new CredentialVerifier(hasher);
    const digest = await hasher.hash('right');
    expect(await verifier.verify('wrong', digest)).toBe(false);
    expect(await verifier.verify('wrong', null)).toBe(false);
  });
});
