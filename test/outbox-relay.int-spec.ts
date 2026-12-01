import request from 'supertest';
import { IsNull } from 'typeorm';
import { OutboxEvent } from '../src/outbox/entities/outbox-event.entity';
import { OutboxRelay } from '../src/outbox/outbox.relay';
import { createTestApp, TestContext } from './helpers/test-app';

describe('OutboxRelay (integration)', () => {
  let ctx: TestContext;
  let relay: OutboxRelay;

  beforeAll(async () => {
    ctx = await createTestApp();
    relay = ctx.app.get(OutboxRelay);
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    await ctx.dataSource.query('DELETE FROM outbox_events');
    ctx.publisher.published.length = 0;
    ctx.publisher.failNext = 0;
  });

  const createPayment = (key: string) =>
    request(ctx.app.getHttpServer())
      .post('/payments')
      .set('Idempotency-Key', key)
      .send({ merchantReference: key, amountMinor: 100, currency: 'ETB', provider: 'sandbox' })
      .expect(201);

  it('publishes pending events once and marks them published', async () => {
    await createPayment('relay-1');
    await createPayment('relay-2');

    expect(await relay.relayBatch()).toEqual({ published: 2, failed: 0 });
    expect(await relay.relayBatch()).toEqual({ published: 0, failed: 0 });
    expect(ctx.publisher.published).toHaveLength(2);

    const pending = await ctx.dataSource.getRepository(OutboxEvent).countBy({ publishedAt: IsNull() });
    expect(pending).toBe(0);
  });

  it('backs off after a failed publish and retries later', async () => {
    await createPayment('relay-fail');
    ctx.publisher.failNext = 1;

    expect(await relay.relayBatch()).toEqual({ published: 0, failed: 1 });
    // Not yet due: next_attempt_at is in the future.
    expect(await relay.relayBatch()).toEqual({ published: 0, failed: 0 });

    await ctx.dataSource.query(`UPDATE outbox_events SET next_attempt_at = now() - interval '1 second'`);
    expect(await relay.relayBatch()).toEqual({ published: 1, failed: 0 });

    const [row] = await ctx.dataSource.getRepository(OutboxEvent).find();
    expect(row.attempts).toBe(1);
    expect(row.lastError).toBeNull();
  });

  it('never double-publishes when relays run concurrently (SKIP LOCKED)', async () => {
    for (let i = 0; i < 10; i++) await createPayment(`relay-conc-${i}`);

    const results = await Promise.all([relay.relayBatch(), relay.relayBatch(), relay.relayBatch()]);

    const total = results.reduce((sum, r) => sum + r.published, 0);
    expect(total).toBe(10);
    const ids = ctx.publisher.published.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
