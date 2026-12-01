import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { OutboxEvent } from './entities/outbox-event.entity';
import { EventPublisher } from './event-publisher';
import { OutboxRelay } from './outbox.relay';

function makeEvent(id: string): OutboxEvent {
  return Object.assign(new OutboxEvent(), {
    id,
    aggregateType: 'payment',
    aggregateId: `agg-${id}`,
    eventType: 'payment.created',
    payload: { id },
    attempts: 0,
    lastError: null,
    nextAttemptAt: new Date(),
    publishedAt: null,
    createdAt: new Date(),
  });
}

function setup(events: OutboxEvent[], publish: EventPublisher['publish']) {
  const qb: Record<string, jest.Mock> = {};
  for (const m of ['where', 'andWhere', 'orderBy', 'limit', 'setLock', 'setOnLocked']) {
    qb[m] = jest.fn().mockReturnValue(qb);
  }
  qb.getMany = jest.fn().mockResolvedValue(events);

  const manager = {
    createQueryBuilder: jest.fn().mockReturnValue(qb),
    save: jest.fn(async (e: OutboxEvent) => e),
  };
  const dataSource = {
    transaction: jest.fn(async (fn: (m: typeof manager) => unknown) => fn(manager)),
  } as unknown as DataSource;
  const config = {
    get: jest.fn((key: string) => ({ 'outbox.batchSize': 10, 'outbox.maxAttempts': 5 })[key]),
  } as unknown as ConfigService<never, true>;

  const relay = new OutboxRelay(dataSource, { publish }, config as never);
  return { relay, manager, qb };
}

describe('OutboxRelay.relayBatch', () => {
  it('publishes each event and stamps publishedAt', async () => {
    const events = [makeEvent('1'), makeEvent('2')];
    const publish = jest.fn().mockResolvedValue(undefined);
    const { relay, manager, qb } = setup(events, publish);

    const result = await relay.relayBatch();

    expect(result).toEqual({ published: 2, failed: 0 });
    expect(publish).toHaveBeenCalledWith(expect.objectContaining({ id: '1', type: 'payment.created' }));
    expect(events.every((e) => e.publishedAt instanceof Date)).toBe(true);
    expect(manager.save).toHaveBeenCalledTimes(2);
    expect(qb.setOnLocked).toHaveBeenCalledWith('skip_locked');
  });

  it('records the error and schedules a retry when publishing fails', async () => {
    const event = makeEvent('1');
    const before = Date.now();
    const { relay } = setup([event], jest.fn().mockRejectedValue(new Error('broker down')));

    const result = await relay.relayBatch();

    expect(result).toEqual({ published: 0, failed: 1 });
    expect(event.publishedAt).toBeNull();
    expect(event.attempts).toBe(1);
    expect(event.lastError).toBe('broker down');
    expect(event.nextAttemptAt.getTime()).toBeGreaterThanOrEqual(before + 1000);
  });

  it('keeps going after one event fails', async () => {
    const events = [makeEvent('bad'), makeEvent('good')];
    const publish = jest.fn(async (e: { id: string }) => {
      if (e.id === 'bad') throw new Error('nope');
    });
    const { relay } = setup(events, publish);

    expect(await relay.relayBatch()).toEqual({ published: 1, failed: 1 });
    expect(events[1].publishedAt).not.toBeNull();
  });
});
