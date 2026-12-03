/**
 * @file Field-level encryption port.
 */
import type { CipherEnvelope } from './cipher-envelope.js';

export interface EncryptionService {
  encrypt(plaintext: string): Promise<CipherEnvelope>;
  decrypt(envelope: CipherEnvelope): Promise<string>;
}

export type EncryptionServicePort = EncryptionService;
export type { CipherEnvelope } from './cipher-envelope.js';
