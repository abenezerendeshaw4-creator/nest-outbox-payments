# nest-outbox-payments

A NestJS payments service that shows two patterns I rely on in production payment work:

- **Idempotent payment creation.** Clients send an `Idempotency-Key` header. Retries get the original response, and concurrent duplicates create exactly one payment.
- **Transactional outbox.** Domain events are written in the same database transaction as the state change. A relay then publishes them to RabbitMQ with retries and backoff, so an event is never lost and never published for a rolled-back write.

It's a standalone reconstruction of patterns I used on government and fintech payment systems. It contains no client code.

## Stack

NestJS 11 · TypeORM 0.3 · PostgreSQL 16 · RabbitMQ (amqplib, publisher confirms) · Jest + Supertest · Docker · GitHub Actions

## How it works

```
POST /payments ──► tx { insert payment, insert outbox_event, insert idempotency_key } ──► 201
                                         │
OutboxRelay (every 1s) ── SELECT ... FOR UPDATE SKIP LOCKED ──► RabbitMQ topic exchange
                                         │                         routing key = event type
POST /webhooks/:provider ──► HMAC check ──► tx { dedupe event, lock payment,
                                                 state transition, insert outbox_event }
```

| Concern | Approach |
| --- | --- |
| Duplicate client retries | `idempotency_keys` row inserted in the same transaction. A PK collision from a concurrent request is caught and the winner's response is replayed. A reused key with a different body returns `422`. |
| Duplicate provider webhooks | `processed_webhooks (provider, event_id)` with `ON CONFLICT DO NOTHING`. It rolls back with the transaction, so a failed attempt can be retried. |
| Out-of-order webhooks | An explicit state machine (`PENDING → SUCCEEDED/FAILED`), with the payment row locked `FOR UPDATE`. |
| Multiple relay instances | `FOR UPDATE SKIP LOCKED` batches, so instances never publish the same row twice concurrently. |
| Broker outages | Per-row `attempts`, `last_error` and exponential `next_attempt_at` (1s up to 5 min). |
| Delivery guarantee | At-least-once. The message id is the outbox row id, so consumers can deduplicate on it. |
| Money | Integer minor units (`bigint`), never floats. |

## Running locally

```bash
cp .env.example .env
docker compose up --build        # API on :3000, RabbitMQ UI on :15672
```

Without Docker for the API:

```bash
docker compose up -d postgres rabbitmq
npm install
npm run start:dev
```

### Try it

```bash
curl -s localhost:3000/payments \
  -H 'Content-Type: application/json' -H 'Idempotency-Key: order-42' \
  -d '{"merchantReference":"INV-42","amountMinor":150000,"currency":"ETB","provider":"sandbox"}'

# Simulate the provider callback (signature = HMAC-SHA256 of the raw body)
BODY='{"eventId":"evt_1","providerReference":"<providerReference from above>","status":"SUCCEEDED"}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac change-me | cut -d' ' -f2)
curl -s localhost:3000/webhooks/sandbox -H 'Content-Type: application/json' \
  -H "X-Webhook-Signature: $SIG" -d "$BODY"
```

## Tests

```bash
npm test          # unit tests, no infrastructure needed
npm run test:int  # integration tests, needs Postgres (TEST_DATABASE_ADMIN_URL)
```

The integration suite runs against a real Postgres. It covers concurrent requests with the same idempotency key, webhook replay and ordering, relay retry and backoff, and three relays running concurrently without double-publishing.

## Project layout

```
src/
  common/        hashing, bigint transformer, DB error helpers
  config/        typed configuration
  database/      TypeORM options, data source, migrations
  outbox/        outbox entity, enqueue service, relay, RabbitMQ publisher
  payments/      controllers, services, DTOs, entities, providers, webhook guard
  health/        health endpoint (includes pending outbox count)
test/            integration tests and helpers
```

## Roadmap

See [docs/ISSUES.md](docs/ISSUES.md) for known gaps and planned work.

## License

MIT
