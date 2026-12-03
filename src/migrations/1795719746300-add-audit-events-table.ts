/**
 * @file Append-only audit events table migration.
 */

import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAuditEventsTable1795719746300 implements MigrationInterface {
  name = 'AddAuditEventsTable1795719746300';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "audit_events" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "actorId" character varying(255) NOT NULL, "action" character varying(255) NOT NULL, "target" character varying(255) NOT NULL, "outcome" character varying(32) NOT NULL, "ipHash" character varying(255) NOT NULL, "userAgentHash" character varying(255) NOT NULL, "correlationId" character varying(255) NOT NULL, "occurredAt" TIMESTAMP WITH TIME ZONE NOT NULL, "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb, CONSTRAINT "PK_audit_events" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_events_actorId" ON "audit_events" ("actorId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_events_action" ON "audit_events" ("action")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_audit_events_action"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_audit_events_actorId"`);
    await queryRunner.query(`DROP TABLE "audit_events"`);
  }
}
