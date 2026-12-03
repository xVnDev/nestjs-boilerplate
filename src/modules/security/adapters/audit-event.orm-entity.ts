/**
 * @file Append-only audit event row.
 */

import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { AuditOutcome } from '../domain/audit-event.js';

@Entity('audit_events')
export class AuditEventOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255 })
  actorId!: string;

  @Column({ type: 'varchar', length: 255 })
  action!: string;

  @Column({ type: 'varchar', length: 255 })
  target!: string;

  @Column({ type: 'varchar', length: 32 })
  outcome!: AuditOutcome;

  @Column({ type: 'varchar', length: 255 })
  ipHash!: string;

  @Column({ type: 'varchar', length: 255 })
  userAgentHash!: string;

  @Column({ type: 'varchar', length: 255 })
  correlationId!: string;

  @Column({ type: 'timestamp with time zone' })
  occurredAt!: Date;

  @Column({ type: 'jsonb' })
  metadata!: Record<string, unknown>;
}
