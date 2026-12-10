import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Accounts, sessions, refresh-token families and emailed tokens.
 *
 * `uuidv7()` is built into PostgreSQL 18+, so no extension is created.
 * Every token table keys on the SHA-256 of the token, never the token:
 * `varchar(64)` holds one digest.
 */
export class InitAuth1796880798000 implements MigrationInterface {
  name = 'InitAuth1796880798000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
        "email" character varying(320) NOT NULL,
        "email_verified" boolean NOT NULL DEFAULT false,
        "roles" text array NOT NULL DEFAULT '{customer}',
        "password_hash" character varying(255),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz,
        CONSTRAINT "users_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "users_email_key" ON "users" ("email") WHERE "deleted_at" IS NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE "sessions" (
        "id" character varying(64) NOT NULL,
        "user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "last_active_at" timestamptz NOT NULL,
        "mfa" character varying(16),
        "metadata" jsonb,
        CONSTRAINT "sessions_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "sessions_mfa_check"
          CHECK ("mfa" IN ('pending', 'verified')),
        CONSTRAINT "sessions_user_id_fkey"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "sessions_user_id_idx" ON "sessions" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "sessions_expires_at_idx" ON "sessions" ("expires_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "refresh_token_families" (
        "id" character varying(64) NOT NULL,
        "user_id" uuid NOT NULL,
        "revoked" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "refresh_token_families_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "refresh_token_families_user_id_fkey"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "refresh_token_families_user_id_idx"
         ON "refresh_token_families" ("user_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE "refresh_tokens" (
        "id" character varying(64) NOT NULL,
        "family_id" character varying(64) NOT NULL,
        "user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "family_expires_at" timestamptz NOT NULL,
        "used_at" timestamptz,
        "claims" jsonb,
        CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "refresh_tokens_family_id_fkey"
          FOREIGN KEY ("family_id") REFERENCES "refresh_token_families" ("id")
          ON DELETE CASCADE,
        CONSTRAINT "refresh_tokens_user_id_fkey"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "refresh_tokens_family_id_idx"
         ON "refresh_tokens" ("family_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "refresh_tokens_user_id_idx"
         ON "refresh_tokens" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "refresh_tokens_family_expires_at_idx"
         ON "refresh_tokens" ("family_expires_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "email_tokens" (
        "id" character varying(64) NOT NULL,
        "user_id" uuid NOT NULL,
        "purpose" character varying(32) NOT NULL,
        "email" character varying(320) NOT NULL,
        "fingerprint" character varying(64),
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        CONSTRAINT "email_tokens_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "email_tokens_purpose_check"
          CHECK ("purpose" IN ('password-reset', 'email-verification')),
        CONSTRAINT "email_tokens_user_id_fkey"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "email_tokens_user_id_purpose_idx"
         ON "email_tokens" ("user_id", "purpose")`,
    );
    await queryRunner.query(
      `CREATE INDEX "email_tokens_expires_at_idx"
         ON "email_tokens" ("expires_at")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "email_tokens"`);
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
    await queryRunner.query(`DROP TABLE "refresh_token_families"`);
    await queryRunner.query(`DROP TABLE "sessions"`);
    await queryRunner.query(`DROP TABLE "users"`);
  }
}
