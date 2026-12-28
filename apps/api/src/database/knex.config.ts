import knex, { Knex } from 'knex';
import * as path from 'node:path';
import * as dotenv from 'dotenv';
import { InlineMigrationSource } from './migration-source';

dotenv.config({ path: path.resolve(process.cwd(), '../../.env') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export function buildKnexConfig(): Knex.Config {
  const connection =
    process.env.DATABASE_URL ||
    `postgresql://${process.env.POSTGRES_USER || 'roytable'}:${process.env.POSTGRES_PASSWORD || 'roytable_local_dev_password'}@${process.env.POSTGRES_HOST || '127.0.0.1'}:${process.env.POSTGRES_PORT || '5432'}/${process.env.POSTGRES_DB || 'roytable'}`;

  return {
    client: 'pg',
    connection,
    pool: {
      min: 1,
      max: 10,
      acquireTimeoutMillis: 5000,
    },
    migrations: {
      schemaName: '_nc_meta',
      tableName: 'knex_migrations',
      migrationSource: new InlineMigrationSource(),
    },
  };
}

export function createKnexInstance(): Knex {
  return knex(buildKnexConfig());
}
