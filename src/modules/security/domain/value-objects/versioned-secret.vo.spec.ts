/**
 * @file Unit tests for the versioned secret value object.
 */

import { describe, expect, it } from 'vitest';
import { createSeededFaker } from '../../../../common/fixtures/seeded-faker.js';
import { VersionedSecret } from './versioned-secret.vo.js';

describe('VersionedSecret', () => {
  const faker = createSeededFaker(41);

  it('keeps structured fields immutable and orders versions', () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const first = VersionedSecret.create({
      version: 1,
      value: faker.string.alphanumeric(32),
      createdAt,
      isActive: true,
    });
    const second = VersionedSecret.create({
      version: 2,
      value: faker.string.alphanumeric(32),
      createdAt,
    });

    expect(first).toMatchObject({ version: 1, isActive: true, createdAt });
    expect(second.isActive).toBe(false);
    expect(second.isNewerThan(first)).toBe(true);
    expect(first.isNewerThan(second)).toBe(false);
  });

  it('activates and deactivates through immutable copies', () => {
    const secret = VersionedSecret.create({
      version: 3,
      value: faker.string.alphanumeric(32),
    });

    const active = secret.activate();
    expect(active.isActive).toBe(true);
    expect(secret.isActive).toBe(false);

    const inactive = active.deactivate();
    expect(inactive.isActive).toBe(false);
    expect(active.isActive).toBe(true);
    expect(inactive).not.toBe(active);
  });

  it('defaults createdAt to now and rejects invalid input', () => {
    const secret = VersionedSecret.create({
      version: 1,
      value: faker.string.alphanumeric(8),
    });
    expect(secret.createdAt).toBeInstanceOf(Date);

    expect(() => new VersionedSecret({ version: 0, value: 'x' })).toThrow(
      'positive integer',
    );
    expect(() => new VersionedSecret({ version: 1.5, value: 'x' })).toThrow(
      'positive integer',
    );
    expect(() => new VersionedSecret({ version: 1, value: '' })).toThrow(
      'non-empty',
    );
    expect(
      () =>
        new VersionedSecret({
          version: 1,
          value: 'x',
          createdAt: new Date('invalid'),
        }),
    ).toThrow('valid date');
  });
});
