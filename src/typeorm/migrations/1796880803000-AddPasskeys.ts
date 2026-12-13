import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Passkeys registered to accounts, and the challenges in flight. */
export class AddPasskeys1796880803000 implements MigrationInterface {
  name = 'AddPasskeys1796880803000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const statement of [
      `CREATE TABLE "passkeys" (
        "id" character varying(255) NOT NULL,
        "user_id" uuid NOT NULL,
        "user_handle" character varying(128) NOT NULL,
        "public_key" text NOT NULL,
        "algorithm" character varying(16) NOT NULL,
        "counter" bigint NOT NULL,
        "transports" text array,
        "created_at" timestamptz NOT NULL,
        "last_used_at" timestamptz,
        CONSTRAINT "passkeys_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "passkeys_user_id_fkey" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )`,
      `CREATE INDEX "passkeys_user_id_idx" ON "passkeys" ("user_id")`,
      `CREATE TABLE "passkey_challenges" (
        "id" character varying(64) NOT NULL,
        "type" character varying(16) NOT NULL,
        "user_id" uuid,
        "user_handle" character varying(128),
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        CONSTRAINT "passkey_challenges_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "passkey_challenges_user_id_fkey" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )`,
      `CREATE INDEX "passkey_challenges_expires_at_idx" ON "passkey_challenges" ("expires_at")`,
    ]) {
      await queryRunner.query(statement);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "passkey_challenges"`);
    await queryRunner.query(`DROP TABLE "passkeys"`);
  }
}
