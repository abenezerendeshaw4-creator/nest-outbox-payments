export interface AppConfig {
  port: number;
  rabbitmq: { url: string; exchange: string };
  outbox: { batchSize: number; maxAttempts: number; enabled: boolean };
}

export default (): AppConfig => ({
  port: Number(process.env.PORT ?? 3000),
  rabbitmq: {
    url: process.env.RABBITMQ_URL ?? 'amqp://guest:guest@localhost:5672',
    exchange: process.env.RABBITMQ_EXCHANGE ?? 'payments.events',
  },
  outbox: {
    batchSize: Number(process.env.OUTBOX_BATCH_SIZE ?? 50),
    maxAttempts: Number(process.env.OUTBOX_MAX_ATTEMPTS ?? 10),
    enabled: process.env.OUTBOX_RELAY_ENABLED !== 'false',
  },
});
