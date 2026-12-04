/**
 * @file Field encryption migration for sensitive user columns.
 */

import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from 'node:crypto';
import { MigrationInterface, QueryRunner } from 'typeorm';

interface KeyConfig {
  kid: string;
  key: string;
}
interface CipherEnvelope {
  kid: string;
  iv: string;
  authTag: string;
  ciphertext: string;
}
interface UserRow {
  id: string;
  email: string;
  emailBlindIndex: string | null;
}

function keyBuf(b64: string): Buffer {
  const buf = Buffer.from(b64, 'base64');
  if (buf.length !== 32) throw new Error('Invalid encryption key length');
  return buf;
}

function loadKeyring(): {
  activeKid: string;
  keys: Map<string, Buffer>;
  blindIndexKey: Buffer;
} {
  const env = process.env;
  const activeKid = env.ENCRYPTION_ACTIVE_KID ?? 'v1';
  const raw = env.ENCRYPTION_KEYS;
  let entries: KeyConfig[];
  if (raw && raw.trim().length > 0) {
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed)) entries = parsed as KeyConfig[];
    else
      entries = Object.entries(parsed as Record<string, string>).map(
        ([kid, key]) => ({ kid, key }),
      );
  } else {
    entries = [{ kid: activeKid, key: env.ENCRYPTION_KEY ?? '' }];
  }
  const keys = new Map(entries.map((e) => [e.kid, keyBuf(e.key)]));
  if (!keys.has(activeKid)) throw new Error('Active encryption key not found');
  const blindIndexKey = keyBuf(
    env.ENCRYPTION_BLIND_INDEX_KEY ?? env.ENCRYPTION_KEY ?? '',
  );
  return { activeKid, keys, blindIndexKey };
}

function encrypt(
  plaintext: string,
  activeKid: string,
  keys: Map<string, Buffer>,
): string {
  const key = keys.get(activeKid);
  /* v8 ignore next -- defensive: activeKid validated in loadKeyring */
  if (!key) throw new Error('Active encryption key not found');
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const aad = Buffer.from(`${activeKid}:${iv.toString('base64')}`, 'utf8');
  cipher.setAAD(aad);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  const envelope: CipherEnvelope = {
    kid: activeKid,
    iv: iv.toString('base64'),
    authTag: authTag.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
  return JSON.stringify(envelope);
}

function decrypt(stored: string, keys: Map<string, Buffer>): string {
  const envelope = JSON.parse(stored) as CipherEnvelope;
  const key = keys.get(envelope.kid);
  if (!key) throw new Error('Unknown encryption key id');
  const iv = Buffer.from(envelope.iv, 'base64');
  const authTag = Buffer.from(envelope.authTag, 'base64');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAAD(Buffer.from(`${envelope.kid}:${envelope.iv}`, 'utf8'));
  decipher.setAuthTag(authTag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString('utf8');
}

function blindIndex(plaintext: string, key: Buffer): string {
  const h = createHmac('sha256', key);
  h.update('user.email', 'utf8');
  h.update('\0', 'utf8');
  h.update(plaintext, 'utf8');
  return h.digest('hex');
}

export class FieldEncryption1795719746302 implements MigrationInterface {
  name = 'FieldEncryption1795719746302';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "emailBlindIndex" character varying(64)`,
    );

    // The keyring is only needed once there is data to encrypt. Keeping it
    // lazy lets a fresh database (for example the CI migration job) migrate
    // without encryption secrets, while still failing loudly when rows exist
    // and no usable key is configured.
    let rows: UserRow[] = await queryRunner.query(
      `SELECT "id", "email", "emailBlindIndex" FROM "users" WHERE "emailBlindIndex" IS NULL LIMIT 100`,
    );
    if (rows.length > 0) {
      const { activeKid, keys, blindIndexKey } = loadKeyring();
      while (rows.length > 0) {
        for (const row of rows) {
          const plain = row.email;
          // skip already-encrypted envelopes
          let normalizedPlain = plain;
          try {
            const parsed = JSON.parse(plain) as any;
            if (
              parsed?.kid &&
              parsed?.iv &&
              parsed?.authTag &&
              parsed?.ciphertext
            ) {
              normalizedPlain = decrypt(plain, keys);
            }
          } catch {
            // plaintext
          }
          const encrypted = encrypt(normalizedPlain, activeKid, keys);
          const digest = blindIndex(
            normalizedPlain.trim().toLowerCase(),
            blindIndexKey,
          );
          await queryRunner.query(
            `UPDATE "users" SET "email" = $1, "emailBlindIndex" = $2 WHERE "id" = $3`,
            [encrypted, digest, row.id],
          );
        }
        rows = await queryRunner.query(
          `SELECT "id", "email", "emailBlindIndex" FROM "users" WHERE "emailBlindIndex" IS NULL LIMIT 100`,
        );
      }
    }

    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "email" TYPE text`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP CONSTRAINT IF EXISTS "UQ_users_email"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."UQ_users_email"`);
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "emailBlindIndex" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_users_email_blind_index" ON "users" ("emailBlindIndex")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Decrypt in batches back to plaintext. As with `up`, only require the
    // keyring when there are candidate rows so an empty database can be
    // reverted without encryption secrets.
    let rows: Array<{ id: string; email: string }> = await queryRunner.query(
      `SELECT "id", "email" FROM "users" WHERE "email" LIKE '{%' LIMIT 100`,
    );
    if (rows.length > 0) {
      const { keys } = loadKeyring();
      while (rows.length > 0) {
        for (const row of rows) {
          let plain = row.email;
          try {
            plain = decrypt(row.email, keys);
          } catch {
            // leave as-is
          }
          await queryRunner.query(
            `UPDATE "users" SET "email" = $1 WHERE "id" = $2`,
            [plain, row.id],
          );
        }
        rows = await queryRunner.query(
          `SELECT "id", "email" FROM "users" WHERE "email" LIKE '{%' LIMIT 100`,
        );
      }
    }

    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."UQ_users_email_blind_index"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "emailBlindIndex"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "email" TYPE character varying(255)`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "UQ_users_email" UNIQUE ("email")`,
    );
  }
}
