import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The account fields the security features read and write.
 *
 * `locale` and `password_changed_at` were added earlier, by 2.14 and 1.8, so
 * this migration only adds what is still missing. Every column is nullable:
 * rows written before it existed have no value to fill, and the next
 * migration backfills what it can. A later release tightens `locale` to
 * `NOT NULL` once the backfill has run everywhere.
 */
export class AddUserSecurityFields1796880808000 implements MigrationInterface {
  name = 'AddUserSecurityFields1796880808000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const statement of [
      `ALTER TABLE "users" ADD "last_login_at" timestamptz`,
      `ALTER TABLE "users" ADD "disabled_at" timestamptz`,
      `ALTER TABLE "users" ADD "email_verified_at" timestamptz`,
    ]) {
      await queryRunner.query(statement);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const column of [
      'email_verified_at',
      'disabled_at',
      'last_login_at',
    ]) {
      await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "${column}"`);
    }
  }
}
