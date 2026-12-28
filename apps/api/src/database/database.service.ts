import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Knex } from 'knex';
import { createKnexInstance } from './knex.config';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  public readonly knex: Knex;
  private connected = false;

  constructor() {
    this.knex = createKnexInstance();
  }

  async onModuleInit(): Promise<void> {
    await this.checkAndMigrate();
  }

  async checkAndMigrate(): Promise<boolean> {
    try {
      await this.knex.raw('SELECT 1');
      this.connected = true;
      this.logger.log('Connected to PostgreSQL 16');

      if (process.env.AUTO_MIGRATE !== 'false') {
        await this.knex.raw('CREATE SCHEMA IF NOT EXISTS "_nc_meta"');
        const [batchNo, ran] = await this.knex.migrate.latest();
        if (ran.length > 0) {
          this.logger.log(`Ran _nc_meta migrations (batch ${batchNo}): ${ran.join(', ')}`);
        } else {
          this.logger.log('_nc_meta migrations are up to date');
        }
      }
      return true;
    } catch (err: any) {
      this.connected = false;
      this.logger.warn(
        `PostgreSQL unavailable on startup (${err?.message || 'connection error'}). Start Docker Compose (postgres:16-alpine) for full persistence.`,
      );
      return false;
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.knex.raw('SELECT 1');
      this.connected = true;
      return true;
    } catch {
      this.connected = false;
      return false;
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  meta<T extends Record<string, any> = any>(tableName: string) {
    return this.knex.withSchema('_nc_meta').table<T>(tableName);
  }

  async onModuleDestroy(): Promise<void> {
    await this.knex.destroy();
  }
}
