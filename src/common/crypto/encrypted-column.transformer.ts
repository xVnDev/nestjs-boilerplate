/**
 * @file TypeORM value transformer for encrypted columns.
 */

import type { ValueTransformer } from 'typeorm';
import type { CipherEnvelope } from '../../modules/shared/ports/encryption-service.port.js';

function isEnvelope(value: unknown): value is CipherEnvelope {
  return (
    !!value &&
    typeof value === 'object' &&
    typeof (value as CipherEnvelope).kid === 'string' &&
    typeof (value as CipherEnvelope).iv === 'string' &&
    typeof (value as CipherEnvelope).authTag === 'string' &&
    typeof (value as CipherEnvelope).ciphertext === 'string'
  );
}

export interface SyncEncryptionService {
  encryptSync(plaintext: string): CipherEnvelope;
  decryptSync(envelope: CipherEnvelope): string;
}

let registeredEncryption: SyncEncryptionService | undefined;

export function registerEncryptedColumnService(
  service: SyncEncryptionService,
): void {
  registeredEncryption = service;
}

export function clearEncryptedColumnService(): void {
  registeredEncryption = undefined;
}

export class EncryptedColumnTransformer implements ValueTransformer {
  public constructor(private readonly encryption?: SyncEncryptionService) {}

  private getService(): SyncEncryptionService {
    const svc = this.encryption ?? registeredEncryption;
    if (!svc) {
      throw new Error('Encrypted column service not registered');
    }
    return svc;
  }

  /** TypeORM write path: encrypt plaintext and store envelope JSON. */
  public to(value: string | CipherEnvelope | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value) as unknown;
        if (isEnvelope(parsed)) return value;
      } catch {
        // treat as plaintext
      }
      return JSON.stringify(this.getService().encryptSync(value));
    }
    if (isEnvelope(value)) return JSON.stringify(value);
    throw new Error('Invalid encrypted column value');
  }

  /** TypeORM read path: decrypt envelope JSON to plaintext. */
  public from(value: string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    try {
      const parsed = JSON.parse(value) as unknown;
      if (!isEnvelope(parsed)) return value;
      return this.getService().decryptSync(parsed);
    } catch {
      return value;
    }
  }
}
