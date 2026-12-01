import { Module } from '@nestjs/common';
import { EVENT_PUBLISHER } from './event-publisher';
import { OutboxRelay } from './outbox.relay';
import { OutboxService } from './outbox.service';
import { RabbitMqPublisher } from './rabbitmq.publisher';

@Module({
  providers: [
    OutboxService,
    OutboxRelay,
    { provide: EVENT_PUBLISHER, useClass: RabbitMqPublisher },
  ],
  exports: [OutboxService, OutboxRelay],
})
export class OutboxModule {}
