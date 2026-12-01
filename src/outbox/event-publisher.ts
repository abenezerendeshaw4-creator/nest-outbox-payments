export const EVENT_PUBLISHER = Symbol('EVENT_PUBLISHER');

export interface PublishableEvent {
  id: string;
  type: string;
  aggregateId: string;
  payload: Record<string, unknown>;
  occurredAt: Date;
}

/** Transport-agnostic port so the relay can be tested without a broker. */
export interface EventPublisher {
  publish(event: PublishableEvent): Promise<void>;
}
