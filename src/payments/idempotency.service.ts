import { Injectable, UnprocessableEntityException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { IdempotencyKey } from './entities/idempotency-key.entity';

export interface StoredResponse<T> {
  status: number;
  body: T;
  replayed: boolean;
}

@Injectable()
export class IdempotencyService {
  constructor(private readonly dataSource: DataSource) {}

  async find(key: string): Promise<IdempotencyKey | null> {
    return this.dataSource.getRepository(IdempotencyKey).findOneBy({ key });
  }

  /** Returns the stored response, or rejects if the key was used for a different request. */
  replay<T>(record: IdempotencyKey, requestHash: string): StoredResponse<T> {
    if (record.requestHash !== requestHash) {
      throw new UnprocessableEntityException(
        'Idempotency-Key was already used with a different request body',
      );
    }
    return { status: record.responseStatus, body: record.responseBody as T, replayed: true };
  }

  /** Insert inside the business transaction; a concurrent duplicate fails on the primary key. */
  async save(
    manager: EntityManager,
    key: string,
    requestHash: string,
    status: number,
    body: object,
  ): Promise<void> {
    const record = manager.create(IdempotencyKey, {
      key,
      requestHash,
      responseStatus: status,
      responseBody: body,
    });
    // insert (not save) so a duplicate key raises instead of silently updating.
    await manager.insert(IdempotencyKey, record);
  }
}
