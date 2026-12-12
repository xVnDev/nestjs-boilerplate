import type { MigrationInterface, QueryRunner } from 'typeorm';

/** The API keys a customer issues to scripts and partners. */
export class AddApiKeys1796880804000 implements MigrationInterface {
  name = 'AddApiKeys1796880804000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const statement of [
      `
      CREATE TABLE "api_keys" (
        "id" text NOT NULL,
        "user_id" uuid NOT NULL,
        "hash" text NOT NULL,
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        CONSTRAINT "api_keys_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "api_keys_user_id_fkey" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `,
      `CREATE INDEX "api_keys_user_id_idx" ON "api_keys" ("user_id")`,
    ]) {
      await queryRunner.query(statement);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "api_keys"`);
  }
}
