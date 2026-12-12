import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Magic link tokens/codes and browser-to-token handoffs. */
export class AddMagicLink1796880800000 implements MigrationInterface {
  name = 'AddMagicLink1796880800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "magic_links" (
        "id" character varying(64) NOT NULL,
        "email" character varying(320) NOT NULL,
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "redirect_to" text,
        CONSTRAINT "magic_links_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "magic_links_email_idx" ON "magic_links" ("email")`,
    );
    await queryRunner.query(
      `CREATE INDEX "magic_links_expires_at_idx" ON "magic_links" ("expires_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "magic_link_codes" (
        "id" character varying(64) NOT NULL,
        "key" character varying(64) NOT NULL,
        "hash" character varying(64) NOT NULL,
        "link_id" character varying(64) NOT NULL,
        "email" character varying(320) NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        CONSTRAINT "magic_link_codes_pkey" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "magic_link_codes_key_idx" ON "magic_link_codes" ("key")`,
    );
    await queryRunner.query(
      `CREATE INDEX "magic_link_codes_link_id_idx" ON "magic_link_codes" ("link_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "magic_link_codes_email_idx" ON "magic_link_codes" ("email")`,
    );
    await queryRunner.query(
      `CREATE INDEX "magic_link_codes_expires_at_idx" ON "magic_link_codes" ("expires_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "handoffs" (
        "id" character varying(64) NOT NULL,
        "user_id" uuid NOT NULL,
        "code_challenge" character varying(255) NOT NULL,
        "method" character varying(64),
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        CONSTRAINT "handoffs_pkey" PRIMARY KEY ("id"),
        CONSTRAINT "handoffs_user_id_fkey"
          FOREIGN KEY ("user_id") REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "handoffs_user_id_idx" ON "handoffs" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "handoffs_expires_at_idx" ON "handoffs" ("expires_at")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "handoffs"`);
    await queryRunner.query(`DROP TABLE "magic_link_codes"`);
    await queryRunner.query(`DROP TABLE "magic_links"`);
  }
}
