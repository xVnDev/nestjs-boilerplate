import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The language an account reads.
 *
 * A sign-up fills it with the locale its request resolved to. Rows written
 * before this migration stay `NULL`: Phase 5 backfills them with `en`, which
 * keeps the column nullable until every row has a value.
 */
export class AddUserLocale1796880807000 implements MigrationInterface {
  name = 'AddUserLocale1796880807000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" ADD "locale" varchar(16)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "locale"`);
  }
}
