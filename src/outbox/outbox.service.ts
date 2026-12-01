import { Injectable } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { OutboxEvent } from './entities/outbox-event.entity';

export interface NewOutboxEvent {
  aggregateType: string;
  aggregateId: string;
  eventType: string;
  payload: Record<string, unknown>;
}

@Injectable()
export class OutboxService {
  /**
   * Must be called with the same EntityManager as the business write,
   * so the event is committed (or rolled back) atomically with it.
   */
  async enqueue(manager: EntityManager, event: NewOutboxEvent): Promise<OutboxEvent> {
    const row = manager.create(OutboxEvent, { ...event, nextAttemptAt: new Date() });
    return manager.save(row);
  }
}
