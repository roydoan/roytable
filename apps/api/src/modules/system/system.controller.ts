import { Body, Controller, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SystemService, type SystemConfigUpdateDto } from './system.service';

@ApiTags('System & Storage Settings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/system')
export class SystemController {
  constructor(private readonly systemService: SystemService) {}

  @Get('config')
  @ApiOperation({ summary: 'Get sanitized runtime system, database & storage configuration' })
  getConfig(@CurrentUser() user: AuthenticatedUser) {
    return this.systemService.getConfig(user);
  }

  @Post('test-db')
  @ApiOperation({ summary: 'Test live PostgreSQL connection (current or candidate DATABASE_URL)' })
  testDb(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    dto: {
      databaseUrl?: string;
      host?: string;
      port?: number;
      database?: string;
      user?: string;
      password?: string;
      ssl?: boolean;
    },
  ) {
    return this.systemService.testDbConnection(user, dto || {});
  }

  @Post('test-storage')
  @ApiOperation({ summary: 'Test local disk writability or S3 / Cloudflare R2 credentials' })
  testStorage(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    dto: {
      driver?: 'local' | 's3';
      localDir?: string;
      endpoint?: string;
      port?: number;
      useSsl?: boolean;
      bucket?: string;
      accessKey?: string;
      secretKey?: string;
    },
  ) {
    return this.systemService.testStorageConnection(user, dto || {});
  }

  @Post('open-data-folder')
  @ApiOperation({ summary: 'Open canonical RoyTable data directory in Windows Explorer (localhost only)' })
  openDataFolder(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
  ) {
    const ip = req.socket?.remoteAddress || req.ip || '';
    return this.systemService.openDataFolder(user, ip);
  }

  @Get('storage-stats')
  @ApiOperation({ summary: 'Get real disk usage, orphan attachment stats, and stale DB history counts' })
  getStorageStats(@CurrentUser() user: AuthenticatedUser) {
    return this.systemService.getStorageStats(user);
  }

  @Post('cleanup')
  @ApiOperation({ summary: 'Run safe system cleanup (logs, orphan uploads, >30d DB history, PostgreSQL VACUUM)' })
  runCleanup(
    @CurrentUser() user: AuthenticatedUser,
    @Body()
    dto: {
      cleanLogs?: boolean;
      cleanOrphanUploads?: boolean;
      cleanOldDbHistory?: boolean;
    },
  ) {
    return this.systemService.runSafeCleanup(user, dto || {});
  }

  @Put('config')
  @ApiOperation({ summary: 'Validate, back up .env -> .env.bak, and save updated system settings' })
  updateConfig(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SystemConfigUpdateDto,
  ) {
    return this.systemService.updateConfig(user, dto || {});
  }
}
