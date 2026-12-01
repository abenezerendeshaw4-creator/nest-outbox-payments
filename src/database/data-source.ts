import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { buildTypeOrmOptions } from './typeorm.options';

/** Used by the TypeORM CLI (`npm run migration:run`). */
export default new DataSource(buildTypeOrmOptions({ migrationsRun: false }));
