import { HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { isUniqueViolation } from '../common/db-errors';
import { sha256Hex, stableStringify } from '../common/hash';
import { OutboxService } from '../outbox/outbox.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { Payment } from './entities/payment.entity';
import { IdempotencyService, StoredResponse } from './idempotency.service';
import { PaymentStatus } from './payment-status';
import { PaymentResponse, toPaymentResponse } from './payment.mapper';
import { ProviderRegistry } from './providers/provider.registry';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly idempotency: IdempotencyService,
    private readonly outbox: OutboxService,
    private readonly providers: ProviderRegistry,
  ) {}

  async create(
    dto: CreatePaymentDto,
    idempotencyKey: string,
  ): Promise<StoredResponse<PaymentResponse>> {
    const provider = this.providers.get(dto.provider);
    const requestHash = sha256Hex(stableStringify(dto));

    const existing = await this.idempotency.find(idempotencyKey);
    if (existing) return this.idempotency.replay(existing, requestHash);

    try {
      return await this.dataSource.transaction(async (manager) => {
        const draft = manager.create(Payment, {
          ...dto,
          status: PaymentStatus.PENDING,
          providerReference: null,
          failureReason: null,
        });
        const payment = await manager.save(draft);
        payment.providerReference = provider.createReference(payment.id);
        await manager.save(payment);

        await this.outbox.enqueue(manager, {
          aggregateType: 'payment',
          aggregateId: payment.id,
          eventType: 'payment.created',
          payload: { ...toPaymentResponse(payment) },
        });

        const body = toPaymentResponse(payment, provider.checkoutUrl(payment.providerReference));
        await this.idempotency.save(manager, idempotencyKey, requestHash, HttpStatus.CREATED, body);
        return { status: HttpStatus.CREATED, body, replayed: false };
      });
    } catch (err) {
      // Lost a race with a concurrent request carrying the same key: replay its result.
      if (isUniqueViolation(err)) {
        const winner = await this.idempotency.find(idempotencyKey);
        if (winner) return this.idempotency.replay(winner, requestHash);
      }
      throw err;
    }
  }

  async findOne(id: string): Promise<PaymentResponse> {
    const payment = await this.dataSource.getRepository(Payment).findOneBy({ id });
    if (!payment) throw new NotFoundException(`Payment ${id} not found`);
    return toPaymentResponse(payment);
  }
}
