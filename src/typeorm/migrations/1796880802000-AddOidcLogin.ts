import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Sign-ins with an OIDC provider that are under way, keyed by `state`. */
export class AddOidcLogin1796880802000 implements MigrationInterface {
  name = 'AddOidcLogin1796880802000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const statement of [
      `CREATE TABLE "oidc_logins" (
        "state" character varying(64) NOT NULL,
        "provider" character varying(64) NOT NULL,
        "code_verifier" character varying(128) NOT NULL,
        "nonce" character varying(255),
        "redirect_to" text,
        "link_user_id" uuid,
        "link_session_id" character varying(64),
        "created_at" timestamptz NOT NULL,
        "expires_at" timestamptz NOT NULL,
        CONSTRAINT "oidc_logins_pkey" PRIMARY KEY ("state")
      )`,
      `CREATE INDEX "oidc_logins_expires_at_idx" ON "oidc_logins" ("expires_at")`,
    ]) {
      await queryRunner.query(statement);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "oidc_logins"`);
  }
}
