import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Fills the account fields added before this release.
 *
 * Accounts created before the locale column existed read as `en`, so that is
 * what they store; a later release can then make the column `NOT NULL`.
 *
 * `email_verified_at` is an approximation: the schema only kept the boolean,
 * so a verified account is stamped with the last time its row changed, which
 * is at or after the verification. The timestamp matters for ordering, not
 * for proving when the address was verified.
 */
export class BackfillUserSecurityFields1796880809000 implements MigrationInterface {
  name = 'BackfillUserSecurityFields1796880809000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "users" SET "locale" = 'en' WHERE "locale" IS NULL`,
    );
    await queryRunner.query(
      `UPDATE "users" SET "email_verified_at" = "updated_at" WHERE "email_verified" = true AND "email_verified_at" IS NULL`,
    );
  }

  /**
   * A backfill cannot be undone precisely: once the rows carry `en` or a
   * verification time, nothing tells a backfilled value from one the app
   * wrote. Reverting therefore keeps the data; the columns themselves are
   * dropped by the migration that added them.
   */
  async down(): Promise<void> {}
}
