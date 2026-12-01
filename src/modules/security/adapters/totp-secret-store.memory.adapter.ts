/**
 * @file In-memory TOTP secret store fallback adapter.
 */

import type { TotpSecretStorePort } from '../domain/ports/totp-secret-store.port.js';
import { TotpEnrollment } from '../domain/entities/totp-enrollment.entity.js';

export class TotpSecretStoreMemoryAdapter implements TotpSecretStorePort {
  private readonly store = new Map<string, TotpEnrollment>();

  public async save(enrollment: TotpEnrollment): Promise<void> {
    this.store.set(
      enrollment.userId,
      new TotpEnrollment(
        enrollment.userId,
        enrollment.secret,
        enrollment.enabled,
      ),
    );
  }

  public async findByUser(userId: string): Promise<TotpEnrollment | null> {
    const found = this.store.get(userId);
    if (!found) return null;
    return new TotpEnrollment(found.userId, found.secret, found.enabled);
  }

  public async delete(userId: string): Promise<void> {
    this.store.delete(userId);
  }
}

export const InMemoryTotpSecretStoreAdapter = TotpSecretStoreMemoryAdapter;
export const MemoryTotpSecretStoreAdapter = TotpSecretStoreMemoryAdapter;
