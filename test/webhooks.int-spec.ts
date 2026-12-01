import request from 'supertest';
import { OutboxEvent } from '../src/outbox/entities/outbox-event.entity';
import { signPayload } from '../src/payments/guards/webhook-signature.guard';
import { createTestApp, TestContext } from './helpers/test-app';

describe('POST /webhooks/:provider (integration)', () => {
  let ctx: TestContext;
  let payment: { id: string; providerReference: string };

  beforeAll(async () => {
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx.app.close();
  });

  beforeEach(async () => {
    const res = await request(ctx.app.getHttpServer())
      .post('/payments')
      .set('Idempotency-Key', `wh-${Date.now()}-${Math.random()}`)
      .send({ merchantReference: 'INV-WH', amountMinor: 5000, currency: 'ETB', provider: 'sandbox' })
      .expect(201);
    payment = res.body;
  });

  const sendWebhook = (payload: object, secret = 'test-secret') => {
    const raw = JSON.stringify(payload);
    return request(ctx.app.getHttpServer())
      .post('/webhooks/sandbox')
      .set('Content-Type', 'application/json')
      .set('X-Webhook-Signature', signPayload(raw, secret))
      .send(raw);
  };

  it('marks the payment as succeeded and emits payment.succeeded', async () => {
    const res = await sendWebhook({
      eventId: `evt-${payment.id}`,
      providerReference: payment.providerReference,
      status: 'SUCCEEDED',
    }).expect(200);

    expect(res.body).toEqual({ applied: true, paymentId: payment.id, status: 'SUCCEEDED' });
    const types = (await ctx.dataSource.getRepository(OutboxEvent).findBy({ aggregateId: payment.id }))
      .map((e) => e.eventType)
      .sort();
    expect(types).toEqual(['payment.created', 'payment.succeeded']);
  });

  it('ignores a replayed provider event', async () => {
    const event = { eventId: `evt-dup-${payment.id}`, providerReference: payment.providerReference, status: 'FAILED' };
    await sendWebhook(event).expect(200);
    const res = await sendWebhook(event).expect(200);
    expect(res.body).toEqual({ applied: false, reason: 'duplicate' });
  });

  it('does not let a late FAILED override SUCCEEDED', async () => {
    await sendWebhook({ eventId: `a-${payment.id}`, providerReference: payment.providerReference, status: 'SUCCEEDED' });
    const res = await sendWebhook({
      eventId: `b-${payment.id}`,
      providerReference: payment.providerReference,
      status: 'FAILED',
    }).expect(200);

    expect(res.body).toEqual({ applied: false, reason: 'invalid-transition' });
    const current = await request(ctx.app.getHttpServer()).get(`/payments/${payment.id}`);
    expect(current.body.status).toBe('SUCCEEDED');
  });

  it('rejects a bad signature', async () => {
    await sendWebhook(
      { eventId: 'x', providerReference: payment.providerReference, status: 'SUCCEEDED' },
      'wrong-secret',
    ).expect(401);
  });

  it('returns 404 for an unknown reference and does not mark the event processed', async () => {
    const event = { eventId: 'evt-unknown', providerReference: 'sbx_missing', status: 'SUCCEEDED' };
    await sendWebhook(event).expect(404);
    await sendWebhook(event).expect(404); // still 404, not "duplicate" — the insert was rolled back
  });
});
