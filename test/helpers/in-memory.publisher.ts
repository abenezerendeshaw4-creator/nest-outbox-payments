import { EventPublisher, PublishableEvent } from '../../src/outbox/event-publisher';

export class InMemoryPublisher implements EventPublisher {
  readonly published: PublishableEvent[] = [];
  failNext = 0;

  async publish(event: PublishableEvent): Promise<void> {
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error('simulated broker outage');
    }
    this.published.push(event);
  }
}
