import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Creates the tables that hold MFA state: enrolled authenticators, recovery
 * code hashes, and failed-attempt counters.
 */
export class AddMfa1796880799000 implements MigrationInterface {
  name = 'AddMfa1796880799000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "mfa_authenticators" (
        "user_id" uuid NOT NULL,
        "secret" text NOT NULL,
        "confirmed" boolean NOT NULL,
        "pending_secret" text,
        "last_used_step" integer,
        CONSTRAINT "mfa_authenticators_pkey" PRIMARY KEY ("user_id"),
        CONSTRAINT "mfa_authenticators_user_id_fkey"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "mfa_recovery_codes" (
        "user_id" uuid NOT NULL,
        "code_hash" character varying(64) NOT NULL,
        CONSTRAINT "mfa_recovery_codes_pkey" PRIMARY KEY ("user_id", "code_hash"),
        CONSTRAINT "mfa_recovery_codes_user_id_fkey"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "mfa_failures" (
        "id" integer GENERATED ALWAYS AS IDENTITY NOT NULL,
        "user_id" uuid NOT NULL,
        "failed_at" timestamptz NOT NULL,
        CONSTRAINT "mfa_failures_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "mfa_failures_user_id_fkey"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    for (const [name, columns] of [
      ['mfa_failures_user_id_failed_at_idx', '"user_id", "failed_at"'],
      ['mfa_failures_failed_at_idx', '"failed_at"'],
    ]) {
      await queryRunner.query(
        `CREATE INDEX "${name}" ON "mfa_failures" (${columns})`,
      );
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "mfa_failures"`);
    await queryRunner.query(`DROP TABLE "mfa_recovery_codes"`);
    await queryRunner.query(`DROP TABLE "mfa_authenticators"`);
  }
}
