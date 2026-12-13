import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, type QueryDeepPartialEntity, Repository } from 'typeorm';
import { SecurityEventEntity } from '../entities/security-event.entity.js';

/** One event to append to the audit trail. */
export interface NewSecurityEvent {
  userId?: string | null;
  type: string;
  ip?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

/**
 * The security_events table.
 *
 * It is append-only: nothing updates a row. The newest events of one account
 * are read for its history, and the retention job deletes everything older
 * than a cutoff.
 */
@Injectable()
export class SecurityEventsRepository {
  constructor(
    @InjectRepository(SecurityEventEntity)
    private readonly events: Repository<SecurityEventEntity>,
  ) {}

  async record(input: NewSecurityEvent): Promise<void> {
    // The JSON column is typed as `Record<string, unknown>`, which this
    // TypeORM version does not accept in an insert without the cast.
    const row = {
      userId: input.userId ?? null,
      type: input.type,
      ip: input.ip ?? null,
      userAgent: input.userAgent ?? null,
      metadata: input.metadata ?? null,
    } as unknown as QueryDeepPartialEntity<SecurityEventEntity>;

    await this.events.insert(row);
  }

  /** The newest events of one account, newest first. */
  listForUser(userId: string, limit: number): Promise<SecurityEventEntity[]> {
    return this.events.find({
      where: { userId },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: limit,
    });
  }

  /** Deletes the events created before `cutoff` and answers how many went. */
  async purgeOlderThan(cutoff: Date): Promise<number> {
    const { affected } = await this.events.delete({
      createdAt: LessThan(cutoff),
    });

    return affected ?? 0;
  }
}
