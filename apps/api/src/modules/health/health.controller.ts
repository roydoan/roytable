import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { HealthResponse } from '@nc/shared';
import { DatabaseService } from '../../database/database.service';

@ApiTags('Health')
@Controller('api/v1')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  @Get('health')
  @ApiOperation({ summary: 'Service & PostgreSQL health check' })
  async health(): Promise<HealthResponse> {
    const dbOk = await this.db.ping();
    return {
      status: dbOk ? 'ok' : 'degraded',
      service: 'roytable-api',
      version: '0.1.0',
      uptime: Math.floor(process.uptime()),
      database: dbOk ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    };
  }

  @Get('db/meta/nocodb/info')
  @ApiOperation({ summary: 'RoyTable local instance bootstrap metadata' })
  info() {
    return {
      version: '0.1.0',
      edition: 'local-enterprise-unlocked',
      authType: 'jwt',
      telemetry: false,
      paywall: false,
      supportedLocales: ['en', 'vi'],
    };
  }
}
