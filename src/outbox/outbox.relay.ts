import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { AppConfig } from '../config/configuration';
import { backoffMs } from './backoff';
import { OutboxEvent } from './entities/outbox-event.entity';
import { EVENT_PUBLISHER, EventPublisher } from './event-publisher';

export interface RelayResult {
  published: number;
  failed: number;
}

@Injectable()
export class OutboxRelay {
  private readonly logger = new Logger(OutboxRelay.name);
  private running = false;

  constructor(
    private readonly dataSource: DataSource,
    @Inject(EVENT_PUBLISHER) private readonly publisher: EventPublisher,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  @Interval(1_000)
  async tick(): Promise<void> {
    if (!this.config.get('outbox.enabled', { infer: true }) || this.running) return;
    this.running = true;
    try {
      await this.relayBatch();
    } catch (err) {
      this.logger.error(`Outbox relay tick failed: ${(err as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /**
   * Claims a batch with FOR UPDATE SKIP LOCKED so several service instances can relay
   * concurrently without double-publishing the same row. Delivery is at-least-once:
   * consumers should de-duplicate on the message id (the outbox row id).
   */
  async relayBatch(): Promise<RelayResult> {
    const batchSize = this.config.get('outbox.batchSize', { infer: true });
    const maxAttempts = this.config.get('outbox.maxAttempts', { infer: true });

    return this.dataSource.transaction(async (manager) => {
      const events = await manager
        .createQueryBuilder(OutboxEvent, 'e')
        .where('e.published_at IS NULL')
        .andWhere('e.next_attempt_at <= now()')
        .andWhere('e.attempts < :maxAttempts', { maxAttempts })
        .orderBy('e.created_at', 'ASC')
        .limit(batchSize)
        .setLock('pessimistic_write')
        .setOnLocked('skip_locked')
        .getMany();

      const result: RelayResult = { published: 0, failed: 0 };
      for (const event of events) {
        try {
          await this.publisher.publish({
            id: event.id,
            type: event.eventType,
            aggregateId: event.aggregateId,
            payload: event.payload,
            occurredAt: event.createdAt,
          });
          event.publishedAt = new Date();
          event.lastError = null;
          result.published++;
        } catch (err) {
          event.attempts += 1;
          event.lastError = (err as Error).message;
          event.nextAttemptAt = new Date(Date.now() + backoffMs(event.attempts));
          result.failed++;
          this.logger.warn(`Publish failed for outbox ${event.id}: ${event.lastError}`);
        }
        await manager.save(event);
      }
      return result;
    });
  }
}
