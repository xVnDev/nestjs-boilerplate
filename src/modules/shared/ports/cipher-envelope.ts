/**
 * @file Cipher envelope for versioned AES-256-GCM encryption.
 */

export interface CipherEnvelope {
  /** Key version identifier used to encrypt. */
  kid: string;
  /** Base64-encoded 12-byte IV. */
  iv: string;
  /** Base64-encoded auth tag. */
  authTag: string;
  /** Base64-encoded ciphertext. */
  ciphertext: string;
}
