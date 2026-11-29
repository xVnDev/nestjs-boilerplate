/**
 * @file Add emailVerified column to users table migration.
 */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserEmailVerified1795719746299 implements MigrationInterface {
  name = 'AddUserEmailVerified1795719746299';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "emailVerified" boolean NOT NULL DEFAULT true`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "emailVerified"`);
  }
}
