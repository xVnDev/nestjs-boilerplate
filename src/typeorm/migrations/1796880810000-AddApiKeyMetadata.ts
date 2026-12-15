import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * What a key is for, what it may do, when it was last used and whether it was
 * revoked.
 *
 * Existing keys keep working: a name is optional, the scopes default to
 * `read` and `write`, and a key is revoked only when `revoked_at` is set.
 * Revoking becomes a soft delete, so the history of who issued what survives.
 */
export class AddApiKeyMetadata1796880810000 implements MigrationInterface {
  name = 'AddApiKeyMetadata1796880810000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const statement of [
      `ALTER TABLE "api_keys" ADD "name" character varying(64)`,
      `ALTER TABLE "api_keys" ADD "scopes" text array NOT NULL DEFAULT '{read,write}'`,
      `ALTER TABLE "api_keys" ADD "last_used_at" timestamptz`,
      `ALTER TABLE "api_keys" ADD "revoked_at" timestamptz`,
    ]) {
      await queryRunner.query(statement);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    for (const column of ['revoked_at', 'last_used_at', 'scopes', 'name']) {
      await queryRunner.query(`ALTER TABLE "api_keys" DROP COLUMN "${column}"`);
    }
  }
}
