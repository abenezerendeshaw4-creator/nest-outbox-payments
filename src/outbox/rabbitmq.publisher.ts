import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChannelModel, ConfirmChannel, connect } from 'amqplib';
import { AppConfig } from '../config/configuration';
import { EventPublisher, PublishableEvent } from './event-publisher';

/** Publishes to a durable topic exchange using publisher confirms. */
@Injectable()
export class RabbitMqPublisher implements EventPublisher, OnModuleDestroy {
  private readonly logger = new Logger(RabbitMqPublisher.name);
  private connection?: ChannelModel;
  private channel?: ConfirmChannel;

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  async publish(event: PublishableEvent): Promise<void> {
    const channel = await this.getChannel();
    const exchange = this.config.get('rabbitmq.exchange', { infer: true });
    const body = Buffer.from(JSON.stringify(event));

    channel.publish(exchange, event.type, body, {
      persistent: true,
      contentType: 'application/json',
      messageId: event.id,
      timestamp: Math.floor(event.occurredAt.getTime() / 1000),
      type: event.type,
    });
    await channel.waitForConfirms();
  }

  async onModuleDestroy(): Promise<void> {
    await this.channel?.close().catch(() => undefined);
    await this.connection?.close().catch(() => undefined);
  }

  private async getChannel(): Promise<ConfirmChannel> {
    if (this.channel) return this.channel;

    const url = this.config.get('rabbitmq.url', { infer: true });
    const exchange = this.config.get('rabbitmq.exchange', { infer: true });
    this.connection = await connect(url);
    this.connection.on('close', () => this.reset('connection closed'));
    this.connection.on('error', (err: Error) => this.reset(err.message));

    const channel = await this.connection.createConfirmChannel();
    await channel.assertExchange(exchange, 'topic', { durable: true });
    this.channel = channel;
    return channel;
  }

  private reset(reason: string): void {
    this.logger.warn(`RabbitMQ connection reset: ${reason}`);
    this.channel = undefined;
    this.connection = undefined;
  }
}
