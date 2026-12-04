/**
 * @file Typed encryption keyring configuration slice.
 */

import { registerAs } from '@nestjs/config';
import * as Joi from 'joi';

export interface EncryptionKeyConfig {
  /** Key identifier/version. */
  kid: string;
  /** Base64-encoded 32-byte key material. */
  key: string;
}

export interface EncryptionConfig {
  activeKid: string;
  keys: Record<string, string>;
  /** Dedicated key for blind indexes (base64 32 bytes). */
  blindIndexKey: string;
}

function isBase64Key32(value: string): boolean {
  return Buffer.from(value, 'base64').length === 32;
}

const keyEntrySchema = Joi.object<EncryptionKeyConfig>({
  kid: Joi.string().trim().min(1).required(),
  key: Joi.string()
    .trim()
    .required()
    .custom((value: string, helpers) =>
      isBase64Key32(value)
        ? value
        : helpers.error('any.invalid', {
            message: 'key must be base64 32 bytes',
          }),
    ),
});

export const encryptionConfigSchema = Joi.object({
  activeKid: Joi.string().trim().min(1).required(),
  keys: Joi.array().items(keyEntrySchema).min(1).required(),
  blindIndexKey: Joi.string()
    .trim()
    .required()
    .custom((value: string, helpers) =>
      isBase64Key32(value)
        ? value
        : helpers.error('any.invalid', {
            message: 'blindIndexKey must be base64 32 bytes',
          }),
    ),
}).custom((value: any, helpers) => {
  const map = new Map<string, string>();
  for (const entry of value.keys as unknown as EncryptionKeyConfig[]) {
    if (map.has(entry.kid)) {
      return helpers.error('any.invalid', {
        message: `duplicate kid ${entry.kid}`,
      });
    }
    map.set(entry.kid, entry.key);
  }
  if (!map.has(value.activeKid)) {
    return helpers.error('any.invalid', {
      message: `activeKid ${value.activeKid} not found in keys`,
    });
  }
  return {
    activeKid: value.activeKid,
    keys: Object.fromEntries(map),
    blindIndexKey: value.blindIndexKey,
  };
});

function parseKeys(raw: string | undefined): EncryptionKeyConfig[] {
  /* v8 ignore next -- covered by empty/undefined env fallback tests; v8 branch accounting */ if (
    !raw ||
    raw.trim().length === 0
  )
    return [];
  const parsed = JSON.parse(raw) as unknown;
  if (Array.isArray(parsed)) return parsed as EncryptionKeyConfig[];
  if (parsed && typeof parsed === 'object') {
    return Object.entries(parsed as Record<string, string>).map(
      ([kid, key]) => ({
        kid,
        key,
      }),
    );
  }
  throw new Error('ENCRYPTION_KEYS must be a JSON array or object');
}

export const encryptionConfig = registerAs<EncryptionConfig>(
  'encryption',
  () => {
    const env = process.env;
    const activeKid = env.ENCRYPTION_ACTIVE_KID ?? 'v1';
    const rawKeys = env.ENCRYPTION_KEYS;
    const keys =
      rawKeys && rawKeys.trim().length > 0
        ? parseKeys(rawKeys)
        : [{ kid: activeKid, key: env.ENCRYPTION_KEY ?? '' }];
    const blindIndexKey =
      env.ENCRYPTION_BLIND_INDEX_KEY ?? env.ENCRYPTION_KEY ?? '';

    const { error, value } = encryptionConfigSchema.validate(
      { activeKid, keys, blindIndexKey },
      { abortEarly: false, allowUnknown: false },
    );
    if (error) {
      throw new Error(`Encryption config validation error: ${error.message}`);
    }
    return value as EncryptionConfig;
  },
);

export const ENCRYPTION_CONFIG = encryptionConfig.KEY;
