/**
 * @file Versioned secrets table migration.
 */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddVersionedSecretsTable1795719746301 implements MigrationInterface {
  name = 'AddVersionedSecretsTable1795719746301';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "versioned_secrets" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "purpose" character varying(64) NOT NULL, "version" integer NOT NULL, "ciphertext" text NOT NULL, "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL, "isActive" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_versioned_secrets" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_versioned_secrets_purpose_version" ON "versioned_secrets" ("purpose", "version")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_versioned_secrets_purpose_active" ON "versioned_secrets" ("purpose", "isActive")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_versioned_secrets_purpose_active"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_versioned_secrets_purpose_version"`,
    );
    await queryRunner.query(`DROP TABLE "versioned_secrets"`);
  }
}
