import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Client } from 'pg';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { EVENT_PUBLISHER } from '../../src/outbox/event-publisher';
import { InMemoryPublisher } from './in-memory.publisher';

const ADMIN_URL = process.env.TEST_DATABASE_ADMIN_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres';
const TEST_DB = 'payments_test';

/** Recreates a clean test database so each suite starts from migrations. */
async function resetDatabase(): Promise<string> {
  const admin = new Client({ connectionString: ADMIN_URL });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${TEST_DB} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${TEST_DB}`);
  await admin.end();
  const url = new URL(ADMIN_URL);
  url.pathname = `/${TEST_DB}`;
  return url.toString();
}

export interface TestContext {
  app: INestApplication;
  dataSource: DataSource;
  publisher: InMemoryPublisher;
}

export async function createTestApp(): Promise<TestContext> {
  process.env.DATABASE_URL = await resetDatabase();
  process.env.OUTBOX_RELAY_ENABLED = 'false'; // tests drive the relay explicitly
  process.env.WEBHOOK_SECRET = 'test-secret';

  const publisher = new InMemoryPublisher();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(EVENT_PUBLISHER)
    .useValue(publisher)
    .compile();

  const app = moduleRef.createNestApplication({ rawBody: true });
  configureApp(app);
  await app.init();
  return { app, dataSource: app.get(DataSource), publisher };
}
