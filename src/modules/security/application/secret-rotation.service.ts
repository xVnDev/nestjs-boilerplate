/**
 * @file Application service that rotates versioned signing and encryption
 * secrets while keeping previous versions verifiable during a grace window.
 */

import { Injectable } from '@nestjs/common';
import type { JsonWebKey, KeyObject } from 'node:crypto';
import { createHash, createPrivateKey, createPublicKey } from 'node:crypto';
import type {
  VersionedSecretPurpose,
  VersionedSecretStore,
} from '../domain/ports/versioned-secret-store.port.js';
import type { VersionedSecret } from '../domain/value-objects/versioned-secret.vo.js';
import type { AuditEmitterLike } from './audit.emitter.js';

/** Purpose used by token signing and verification. */
export const SIGNING_SECRET_PURPOSE = 'signing';
/** Purpose used by field-level encryption consumers. */
export const ENCRYPTION_SECRET_PURPOSE = 'encryption';
/** Default grace window: a previously active signing key stays valid for 24h. */
export const SECRET_ROTATION_GRACE_DEFAULT = 24 * 60 * 60 * 1000;

const KID_PATTERN = /^v(\d+)-([0-9a-f]{16})$/;

/** Options accepted by {@link SecretRotationService}. */
export interface SecretRotationOptions {
  /** How long a retired-from-signing version remains verifiable, in ms. */
  graceMs?: number;
}

/** Material used to sign tokens with the active version. */
export interface SigningKeyMaterial {
  /** Monotonic secret version. */
  version: number;
  /** Version-and-fingerprint key id embedded in the JWT header. */
  kid: string;
  /** RSA private key loaded from the versioned secret. */
  privateKey: KeyObject;
  /** Matching RSA public key. */
  publicKey: KeyObject;
}

/** Material returned to encryption consumers. */
export interface EncryptionKeyMaterial {
  /** Monotonic secret version. */
  version: number;
  /** Plaintext encryption key value. */
  key: string;
}

/** Public keys published for token verification. */
export interface SecretJwks {
  /** Active and in-grace public keys, each keyed by `kid`. */
  keys: Array<JsonWebKey & { kid: string; alg: 'RS256'; use: 'sig' }>;
}

/**
 * Reads the active version per purpose, derives a stable `kid` from the
 * version and public key, and enforces a grace window before old signing
 * versions stop verifying.
 */
@Injectable()
export class SecretRotationService {
  private readonly graceMs: number;

  public constructor(
    private readonly store: VersionedSecretStore,
    options: SecretRotationOptions = {},
    private readonly audit?: AuditEmitterLike,
  ) {
    this.graceMs = options.graceMs ?? SECRET_ROTATION_GRACE_DEFAULT;
  }

  /** Returns the active signing key and its `kid`, or null when none exists. */
  public async getSigningKey(): Promise<SigningKeyMaterial | null> {
    const active = await this.store.getActive(SIGNING_SECRET_PURPOSE);
    return active ? this.materialize(active) : null;
  }

  /** Returns the active encryption key value, or null when none exists. */
  public async getEncryptionKey(): Promise<EncryptionKeyMaterial | null> {
    const active = await this.store.getActive(ENCRYPTION_SECRET_PURPOSE);
    return active ? { version: active.version, key: active.value } : null;
  }

  /**
   * Resolves a public key for verification. The active version always
   * resolves; older versions resolve only while the grace window is open.
   */
  public async getVerificationKey(kid: string): Promise<KeyObject | null> {
    const parsed = KID_PATTERN.exec(kid);
    if (!parsed) return null;

    const active = await this.store.getActive(SIGNING_SECRET_PURPOSE);
    if (!active) return null;

    const secret = await this.store.get(
      Number(parsed[1]),
      SIGNING_SECRET_PURPOSE,
    );
    if (!secret) return null;

    const material = this.materialize(secret);
    if (material.kid !== kid) return null;
    if (!secret.isActive && !this.isWithinGrace(active.createdAt)) return null;
    return material.publicKey;
  }

  /** Returns the verification keys for the active version and any in-grace version. */
  public async getJwks(): Promise<SecretJwks> {
    const active = await this.store.getActive(SIGNING_SECRET_PURPOSE);
    if (!active) return { keys: [] };

    const keys: SecretJwks['keys'] = [];
    for (let version = 1; version <= active.version; version += 1) {
      const secret = await this.store.get(version, SIGNING_SECRET_PURPOSE);
      if (!secret) continue;
      if (!secret.isActive && !this.isWithinGrace(active.createdAt)) continue;

      const material = this.materialize(secret);
      const jwk = material.publicKey.export({ format: 'jwk' }) as JsonWebKey;
      keys.push({ ...jwk, kid: material.kid, alg: 'RS256', use: 'sig' });
    }
    return { keys };
  }

  /** Publishes a new signing key version and makes it active. */
  public rotateSigning(privateKeyPem: string): Promise<VersionedSecret> {
    return this.rotate(SIGNING_SECRET_PURPOSE, privateKeyPem);
  }

  /** Publishes a new encryption key version and makes it active. */
  public rotateEncryption(value: string): Promise<VersionedSecret> {
    return this.rotate(ENCRYPTION_SECRET_PURPOSE, value);
  }

  /** Publishes a new version for an explicit purpose. */
  public async rotate(
    purpose: VersionedSecretPurpose,
    value: string,
  ): Promise<VersionedSecret> {
    const rotated = await this.store.rotate(value, purpose);
    await this.audit?.emit({
      actorId: 'system:secrets-rotation',
      action: 'secrets.rotate',
      target: purpose,
      outcome: 'success',
      metadata: { version: rotated.version },
    });
    return rotated;
  }

  /** Removes one version; retired versions stop verifying immediately. */
  public async retire(
    version: number,
    purpose: VersionedSecretPurpose = SIGNING_SECRET_PURPOSE,
  ): Promise<void> {
    await this.store.retire(version, purpose);
    await this.audit?.emit({
      actorId: 'system:secrets-rotation',
      action: 'secrets.retire',
      target: purpose,
      outcome: 'success',
      metadata: { version },
    });
  }

  /** True while `publishedAt + graceMs` is still in the future. */
  public isWithinGrace(publishedAt: Date): boolean {
    return Date.now() < publishedAt.getTime() + this.graceMs;
  }

  private materialize(secret: VersionedSecret): SigningKeyMaterial {
    const privateKey = createPrivateKey(secret.value);
    if (
      privateKey.type !== 'private' ||
      privateKey.asymmetricKeyType !== 'rsa'
    ) {
      throw new Error('Invalid RSA signing key');
    }
    const publicKey = createPublicKey(privateKey);
    return {
      version: secret.version,
      kid: this.deriveKid(secret.version, publicKey),
      privateKey,
      publicKey,
    };
  }

  private deriveKid(version: number, publicKey: KeyObject): string {
    const pem = publicKey.export({ type: 'spki', format: 'pem' }) as string;
    const fingerprint = createHash('sha256')
      .update(pem)
      .digest('hex')
      .slice(0, 16);
    return `v${version}-${fingerprint}`;
  }
}
