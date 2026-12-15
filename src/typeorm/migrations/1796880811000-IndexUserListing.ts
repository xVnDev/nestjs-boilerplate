import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The index the staff listing pages through.
 *
 * `GET /users` reads accounts oldest first, keyset by `(created_at, id)`, so
 * this index answers both the order and the `> (time, id)` position without
 * sorting the table. It waits until pagination arrived in step 5.8.
 */
export class IndexUserListing1796880811000 implements MigrationInterface {
  name = 'IndexUserListing1796880811000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "users_created_at_id_idx" ON "users" ("created_at", "id")`,
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "users_created_at_id_idx"`);
  }
}
