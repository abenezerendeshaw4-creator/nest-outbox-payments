import request from 'supertest';
import { OutboxEvent } from '../src/outbox/entities/outbox-event.entity';
import { Payment } from '../src/payments/entities/payment.entity';
import { createTestApp, TestContext } from './helpers/test-app';

const body = { merchantReference: 'INV-1001', amountMinor: 150000, currency: 'ETB', provider: 'sandbox' };

describe('POST /payments (integration)', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  const post = (key: string | undefined, payload: object = body) => {
    const req = request(ctx.app.getHttpServer()).post('/payments').send(payload);
    return key ? req.set('Idempotency-Key', key) : req;
  };

  it('creates a pending payment and an outbox event in the same transaction', async () => {
    const res = await post('key-create').expect(201);

    expect(res.body).toMatchObject({ status: 'PENDING', amountMinor: 150000, currency: 'ETB' });
    expect(res.body.providerReference).toMatch(/^sbx_/);
    expect(res.body.checkoutUrl).toContain(res.body.providerReference);

    const events = await ctx.dataSource.getRepository(OutboxEvent).findBy({ aggregateId: res.body.id });
    expect(events.map((e) => e.eventType)).toEqual(['payment.created']);
  });

  it('requires an Idempotency-Key header', async () => {
    await post(undefined).expect(400);
  });

  it('validates the body', async () => {
    await post('key-invalid', { ...body, amountMinor: -5, currency: 'etb' }).expect(400);
  });

  it('rejects unknown providers', async () => {
    await post('key-provider', { ...body, provider: 'nope' }).expect(400);
  });

  it('replays the original response for a repeated key without creating a second payment', async () => {
    const payload = { ...body, merchantReference: 'INV-REPLAY' };
    const first = await post('key-replay', payload).expect(201);
    const second = await post('key-replay', payload).expect(201);

    expect(first.headers['idempotent-replayed']).toBeUndefined();
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(second.body).toEqual(first.body);
    const count = await ctx.dataSource.getRepository(Payment).countBy({ merchantReference: 'INV-REPLAY' });
    expect(count).toBe(1);
  });

  it('returns 422 when a key is reused with a different body', async () => {
    await post('key-mismatch').expect(201);
    await post('key-mismatch', { ...body, amountMinor: 1 }).expect(422);
  });

  it('creates exactly one payment under concurrent requests with the same key', async () => {
    const payload = { ...body, merchantReference: 'INV-RACE' };
    const responses = await Promise.all(Array.from({ length: 8 }, () => post('key-race', payload)));

    expect(responses.every((r) => r.status === 201)).toBe(true);
    expect(new Set(responses.map((r) => r.body.id)).size).toBe(1);
    const count = await ctx.dataSource.getRepository(Payment).countBy({ merchantReference: 'INV-RACE' });
    expect(count).toBe(1);
  });

  it('returns 404 for unknown payments and 400 for malformed ids', async () => {
    const server = ctx.app.getHttpServer();
    await request(server).get('/payments/7d3f1f7e-2c4b-4c38-9d8f-111111111111').expect(404);
    await request(server).get('/payments/not-a-uuid').expect(400);
  });
});
