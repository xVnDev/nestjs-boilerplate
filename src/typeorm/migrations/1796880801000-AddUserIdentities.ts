import type { MigrationInterface, QueryRunner } from 'typeorm';

/** External identities (provider, subject) linked to local accounts. */
export class AddUserIdentities1796880801000 implements MigrationInterface {
  name = 'AddUserIdentities1796880801000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const statement of [
      `CREATE TABLE "user_identities" (
        "provider" character varying(64) NOT NULL,
        "subject" character varying(255) NOT NULL,
        "user_id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "user_identities_pkey" PRIMARY KEY ("provider", "subject"),
        CONSTRAINT "user_identities_user_id_fkey"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )`,
      `CREATE INDEX "user_identities_user_id_idx" ON "user_identities" ("user_id")`,
    ]) {
      await queryRunner.query(statement);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "user_identities"`);
  }
}
