import { CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

/** One row per provider event we have already applied — makes webhook handling replay-safe. */
@Entity('processed_webhooks')
export class ProcessedWebhook {
  @PrimaryColumn()
  provider: string;

  @PrimaryColumn({ name: 'event_id' })
  eventId: string;

  @CreateDateColumn({ name: 'processed_at', type: 'timestamptz' })
  processedAt: Date;
}
