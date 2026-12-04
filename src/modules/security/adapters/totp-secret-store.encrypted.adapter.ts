/**
 * @file Encrypted TOTP secret store adapter (wraps ENCRYPTION_SERVICE).
 */

import type { TotpSecretStorePort } from '../domain/ports/totp-secret-store.port.js';
import type {
  CipherEnvelope,
  EncryptionService,
} from '../../shared/ports/encryption-service.port.js';
import { TotpEnrollment } from '../domain/entities/totp-enrollment.entity.js';

function isStore(v: unknown): v is TotpSecretStorePort {
  return (
    !!v &&
    typeof (v as { save?: unknown }).save === 'function' &&
    typeof (v as { findByUser?: unknown }).findByUser === 'function' &&
    typeof (v as { delete?: unknown }).delete === 'function'
  );
}
function isEncryption(v: unknown): v is EncryptionService {
  return (
    !!v &&
    typeof (v as { encrypt?: unknown }).encrypt === 'function' &&
    typeof (v as { decrypt?: unknown }).decrypt === 'function'
  );
}

function encodeEnvelope(envelope: CipherEnvelope): string {
  return `enc:v1:${Buffer.from(JSON.stringify(envelope), 'utf8').toString('base64')}`;
}

function decodeEnvelope(value: string): CipherEnvelope | null {
  if (!value.startsWith('enc:v1:')) return null;
  try {
    return JSON.parse(
      Buffer.from(value.slice('enc:v1:'.length), 'base64').toString('utf8'),
    ) as CipherEnvelope;
  } catch {
    return null;
  }
}

export class TotpSecretStoreEncryptedAdapter implements TotpSecretStorePort {
  private store: TotpSecretStorePort;
  private encryption: EncryptionService;

  public constructor(...args: unknown[]) {
    let store: TotpSecretStorePort | undefined;
    let encryption: EncryptionService | undefined;
    for (const arg of args) {
      if (arg === undefined || arg === null) continue;
      if (isStore(arg) && !isEncryption(arg))
        store = arg as TotpSecretStorePort;
      else if (isEncryption(arg)) encryption = arg as EncryptionService;
    }
    if (!store) throw new Error('inner store required');
    if (!encryption) throw new Error('encryption service required');
    this.store = store;
    this.encryption = encryption;
  }

  public async save(enrollment: TotpEnrollment): Promise<void> {
    const envelope = await this.encryption.encrypt(enrollment.secret);
    const wrapped = new TotpEnrollment(
      enrollment.userId,
      encodeEnvelope(envelope),
      enrollment.enabled,
    );
    await this.store.save(wrapped);
  }

  public async findByUser(userId: string): Promise<TotpEnrollment | null> {
    const found = await this.store.findByUser(userId);
    if (!found) return null;
    const envelope = decodeEnvelope(found.secret);
    if (!envelope) {
      // legacy/plaintext fallback for pre-envelope rows
      return new TotpEnrollment(found.userId, found.secret, found.enabled);
    }
    const plaintext = await this.encryption.decrypt(envelope);
    return new TotpEnrollment(found.userId, plaintext, found.enabled);
  }

  public async delete(userId: string): Promise<void> {
    await this.store.delete(userId);
  }
}
