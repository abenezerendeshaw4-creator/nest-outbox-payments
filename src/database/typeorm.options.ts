import { DataSourceOptions } from 'typeorm';
import { IdempotencyKey } from '../payments/entities/idempotency-key.entity';
import { Payment } from '../payments/entities/payment.entity';
import { ProcessedWebhook } from '../payments/entities/processed-webhook.entity';
import { OutboxEvent } from '../outbox/entities/outbox-event.entity';
import { InitSchema1733000000000 } from './migrations/1733000000000-InitSchema';

export const ENTITIES = [Payment, IdempotencyKey, ProcessedWebhook, OutboxEvent];

export function buildTypeOrmOptions(overrides: Partial<DataSourceOptions> = {}): DataSourceOptions {
  return {
    type: 'postgres',
    url: process.env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/payments',
    entities: ENTITIES,
    migrations: [InitSchema1733000000000],
    migrationsRun: process.env.DB_MIGRATIONS_RUN !== 'false',
    synchronize: false,
    ...overrides,
  } as DataSourceOptions;
}
