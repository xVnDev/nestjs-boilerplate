import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The audit trail of security-relevant events.
 *
 * `user_id` is nullable and clears when the account is deleted, so the trail
 * survives the account it describes. The retention job scans `created_at`;
 * the per-user history reads `user_id` and `created_at` together.
 */
export class SecurityEvents1796880806000 implements MigrationInterface {
  name = 'SecurityEvents1796880806000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "security_events" (
        "id" uuid NOT NULL DEFAULT uuidv7(),
        "user_id" uuid,
        "type" text NOT NULL,
        "ip" inet,
        "user_agent" text,
        "metadata" jsonb,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "security_events_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "security_events_user_id_fkey" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "security_events_user_id_created_at_idx"
         ON "security_events" ("user_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX "security_events_created_at_idx"
         ON "security_events" ("created_at")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "security_events"`);
  }
}
