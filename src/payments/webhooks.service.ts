import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { OutboxService } from '../outbox/outbox.service';
import { ProviderWebhookDto } from './dto/provider-webhook.dto';
import { Payment } from './entities/payment.entity';
import { canTransition } from './payment-status';
import { toPaymentResponse } from './payment.mapper';

export type WebhookOutcome =
  | { applied: true; paymentId: string; status: string }
  | { applied: false; reason: 'duplicate' | 'already-in-state' | 'invalid-transition' };

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly outbox: OutboxService,
  ) {}

  async handle(provider: string, dto: ProviderWebhookDto): Promise<WebhookOutcome> {
    return this.dataSource.transaction(async (manager) => {
      if (!(await this.markProcessed(manager, provider, dto.eventId))) {
        return { applied: false, reason: 'duplicate' };
      }

      const payment = await manager.findOne(Payment, {
        where: { provider, providerReference: dto.providerReference },
        lock: { mode: 'pessimistic_write' },
      });
      if (!payment) {
        throw new NotFoundException(`No payment for reference ${dto.providerReference}`);
      }

      if (payment.status === dto.status) return { applied: false, reason: 'already-in-state' };
      if (!canTransition(payment.status, dto.status)) {
        this.logger.warn(`Ignoring ${payment.status} -> ${dto.status} for payment ${payment.id}`);
        return { applied: false, reason: 'invalid-transition' };
      }

      payment.status = dto.status;
      payment.failureReason = dto.failureReason ?? null;
      await manager.save(payment);

      await this.outbox.enqueue(manager, {
        aggregateType: 'payment',
        aggregateId: payment.id,
        eventType: `payment.${dto.status.toLowerCase()}`,
        payload: { ...toPaymentResponse(payment) },
      });

      return { applied: true, paymentId: payment.id, status: payment.status };
    });
  }

  /** Returns false if this provider event was already processed. */
  private async markProcessed(
    manager: EntityManager,
    provider: string,
    eventId: string,
  ): Promise<boolean> {
    const rows: unknown[] = await manager.query(
      `INSERT INTO processed_webhooks (provider, event_id) VALUES ($1, $2)
       ON CONFLICT DO NOTHING RETURNING event_id`,
      [provider, eventId],
    );
    return rows.length > 0;
  }
}
