/**
 * @file In-memory versioned secret store fallback adapter.
 */

import type {
  VersionedSecretPurpose,
  VersionedSecretStore,
} from '../domain/ports/versioned-secret-store.port.js';
import { VersionedSecret } from '../domain/value-objects/versioned-secret.vo.js';

const DEFAULT_PURPOSE = 'default';

function clone(secret: VersionedSecret): VersionedSecret {
  return VersionedSecret.create({
    version: secret.version,
    value: secret.value,
    createdAt: secret.createdAt,
    isActive: secret.isActive,
  });
}

/**
 * Production-shaped in-memory store. Rotations are atomic, old versions stay
 * readable during coexistence, and retiring an active version promotes the
 * newest remaining version so callers are never left without an active key.
 */
export class VersionedSecretStoreMemoryAdapter implements VersionedSecretStore {
  private readonly purposes = new Map<string, VersionedSecret[]>();

  public async getActive(
    purpose: VersionedSecretPurpose = DEFAULT_PURPOSE,
  ): Promise<VersionedSecret | null> {
    const active = this.purposes
      .get(purpose)
      ?.find((secret) => secret.isActive);
    return active ? clone(active) : null;
  }

  public async get(
    version: number,
    purpose: VersionedSecretPurpose = DEFAULT_PURPOSE,
  ): Promise<VersionedSecret | null> {
    const found = this.purposes
      .get(purpose)
      ?.find((secret) => secret.version === version);
    return found ? clone(found) : null;
  }

  public async rotate(
    value: string,
    purpose: VersionedSecretPurpose = DEFAULT_PURPOSE,
  ): Promise<VersionedSecret> {
    const existing = this.purposes.get(purpose) ?? [];
    const nextVersion =
      existing.reduce((max, secret) => Math.max(max, secret.version), 0) + 1;
    const rotated = VersionedSecret.create({
      version: nextVersion,
      value,
      createdAt: new Date(),
      isActive: true,
    });
    this.purposes.set(purpose, [
      ...existing.map((secret) => secret.deactivate()),
      rotated,
    ]);
    return clone(rotated);
  }

  public async retire(
    version: number,
    purpose: VersionedSecretPurpose = DEFAULT_PURPOSE,
  ): Promise<void> {
    const existing = this.purposes.get(purpose);
    if (!existing) return;

    const remaining = existing.filter((secret) => secret.version !== version);
    if (remaining.length === existing.length) return;

    if (!remaining.some((secret) => secret.isActive) && remaining.length > 0) {
      const newest = remaining.reduce((latest, secret) =>
        secret.isNewerThan(latest) ? secret : latest,
      );
      this.purposes.set(
        purpose,
        remaining.map((secret) =>
          secret.version === newest.version
            ? secret.activate()
            : secret.deactivate(),
        ),
      );
      return;
    }

    this.purposes.set(purpose, remaining);
  }
}
