import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * When each account last chose a password.
 *
 * Rows written before this migration stay `NULL`: the moment they changed is
 * unknown, and Phase 5 treats a `NULL` as "no change to compare against".
 */
export class AddPasswordChangedAt1796880805000 implements MigrationInterface {
  name = 'AddPasswordChangedAt1796880805000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD "password_changed_at" timestamptz`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN "password_changed_at"`,
    );
  }
}
