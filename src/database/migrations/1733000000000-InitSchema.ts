import { MigrationInterface, QueryRunner } from 'typeorm';

export class InitSchema1733000000000 implements MigrationInterface {
  name = 'InitSchema1733000000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);

    await q.query(`
      CREATE TABLE payments (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        merchant_reference varchar(100) NOT NULL,
        amount_minor bigint NOT NULL CHECK (amount_minor > 0),
        currency char(3) NOT NULL,
        provider varchar(40) NOT NULL,
        provider_reference varchar(120),
        status varchar(20) NOT NULL,
        failure_reason text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `CREATE UNIQUE INDEX ux_payments_provider_ref ON payments (provider, provider_reference)
       WHERE provider_reference IS NOT NULL`,
    );

    await q.query(`
      CREATE TABLE idempotency_keys (
        key varchar(120) PRIMARY KEY,
        request_hash char(64) NOT NULL,
        response_status int NOT NULL,
        response_body jsonb NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);

    await q.query(`
      CREATE TABLE processed_webhooks (
        provider varchar(40) NOT NULL,
        event_id varchar(120) NOT NULL,
        processed_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (provider, event_id)
      )`);

    await q.query(`
      CREATE TABLE outbox_events (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        aggregate_type varchar(60) NOT NULL,
        aggregate_id uuid NOT NULL,
        event_type varchar(80) NOT NULL,
        payload jsonb NOT NULL,
        attempts int NOT NULL DEFAULT 0,
        last_error text,
        next_attempt_at timestamptz NOT NULL DEFAULT now(),
        published_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      )`);
    await q.query(
      `CREATE INDEX ix_outbox_pending ON outbox_events (next_attempt_at)
       WHERE published_at IS NULL`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE outbox_events`);
    await q.query(`DROP TABLE processed_webhooks`);
    await q.query(`DROP TABLE idempotency_keys`);
    await q.query(`DROP TABLE payments`);
  }
}
