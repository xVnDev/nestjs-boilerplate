/**
 * @file AES-256-GCM encryption service with kid-based decryption.
 */

import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type {
  CipherEnvelope,
  EncryptionService,
} from '../../modules/shared/ports/encryption-service.port.js';
import type { EncryptionConfig } from '../config/encryption.config.js';
import type { MetricsService } from '../metrics/metrics.service.js';

function keyFromBase64(value: string): Buffer {
  const key = Buffer.from(value, 'base64');
  if (key.length !== 32) {
    throw new Error('Invalid encryption key length');
  }
  return key;
}

export class AesGcmEncryptionService implements EncryptionService {
  private activeKid: string;
  private readonly keys: Map<string, Buffer>;

  public constructor(
    config: EncryptionConfig,
    private readonly metrics?: MetricsService,
  ) {
    this.activeKid = config.activeKid;
    this.keys = new Map(
      Object.entries(config.keys).map(([kid, key]) => [
        kid,
        keyFromBase64(key),
      ]),
    );
    if (!this.keys.has(this.activeKid)) {
      throw new Error('Active encryption key not found');
    }
  }

  public async encrypt(plaintext: string): Promise<CipherEnvelope> {
    this.metrics?.recordFieldEncryptionOperation('encrypt');
    return this.encryptSync(plaintext);
  }

  public async decrypt(envelope: CipherEnvelope): Promise<string> {
    this.metrics?.recordFieldEncryptionOperation('decrypt');
    return this.decryptSync(envelope);
  }

  public encryptSync(plaintext: string): CipherEnvelope {
    const kid = this.activeKid;
    const key = this.keys.get(kid);
    /* v8 ignore next -- defensive: constructor/rotate guarantee active key */
    if (!key) throw new Error('Active encryption key not found');
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from(`${kid}:${iv.toString('base64')}`, 'utf8'));
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    const authTag = cipher.getAuthTag();
    return {
      kid,
      iv: iv.toString('base64'),
      authTag: authTag.toString('base64'),
      ciphertext: ciphertext.toString('base64'),
    };
  }

  public decryptSync(envelope: CipherEnvelope): string {
    const key = this.keys.get(envelope.kid);
    if (!key) throw new Error('Encryption key not found');
    const iv = Buffer.from(envelope.iv, 'base64');
    const authTag = Buffer.from(envelope.authTag, 'base64');
    const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(Buffer.from(`${envelope.kid}:${envelope.iv}`, 'utf8'));
    decipher.setAuthTag(authTag);
    const plaintext = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
    return plaintext.toString('utf8');
  }

  public rotateActiveKid(nextKid: string): void {
    if (!this.keys.has(nextKid)) {
      this.metrics?.recordKeyRotation('rotate', 'failure');
      throw new Error('Rotation key not found');
    }
    this.activeKid = nextKid;
    this.metrics?.recordKeyRotation('rotate', 'success');
  }
}
