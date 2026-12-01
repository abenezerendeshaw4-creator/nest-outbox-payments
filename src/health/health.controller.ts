import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Controller('health')
export class HealthController {
  constructor(private readonly dataSource: DataSource) {}

  @Get()
  async check(): Promise<{ status: string; pendingOutbox: number }> {
    try {
      const [{ count }] = await this.dataSource.query(
        `SELECT count(*)::int AS count FROM outbox_events WHERE published_at IS NULL`,
      );
      return { status: 'ok', pendingOutbox: count };
    } catch {
      throw new ServiceUnavailableException('database unavailable');
    }
  }
}
