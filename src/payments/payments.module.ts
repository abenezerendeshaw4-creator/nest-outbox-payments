import { Module } from '@nestjs/common';
import { OutboxModule } from '../outbox/outbox.module';
import { IdempotencyService } from './idempotency.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
import { PAYMENT_PROVIDERS } from './providers/payment-provider';
import { ProviderRegistry } from './providers/provider.registry';
import { SandboxProvider } from './providers/sandbox.provider';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';

@Module({
  imports: [OutboxModule],
  controllers: [PaymentsController, WebhooksController],
  providers: [
    PaymentsService,
    WebhooksService,
    IdempotencyService,
    ProviderRegistry,
    { provide: PAYMENT_PROVIDERS, useFactory: () => [new SandboxProvider()] },
  ],
})
export class PaymentsModule {}
