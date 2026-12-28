import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SyncService } from './sync.service';

@ApiTags('Phase 7: Sync Engine (RoyTable, Calendar ICS/CalDAV, App & Custom HTTP)')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Get('bases/:bid/syncs')
  listSyncs(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.syncService.listByBase(bid, user);
  }

  @Post('bases/:bid/syncs')
  @ApiOperation({ summary: 'Create a Sync config (roytable | calendar | app | custom) with optional BullMQ cron schedule' })
  createSync(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.syncService.create(bid, user, body || {});
  }

  @Get('syncs/:syncId')
  getSync(@Param('syncId') syncId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.syncService.getById(syncId, user);
  }

  @Patch('syncs/:syncId')
  updateSync(
    @Param('syncId') syncId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.syncService.update(syncId, user, body || {});
  }

  @Delete('syncs/:syncId')
  deleteSync(@Param('syncId') syncId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.syncService.remove(syncId, user);
  }

  @Post('syncs/:syncId/run')
  @ApiOperation({ summary: 'Trigger a Sync job immediately and record Sync Run Log' })
  runSync(@Param('syncId') syncId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.syncService.triggerNow(syncId, user);
  }

  @Get('syncs/:syncId/runs')
  listSyncRuns(@Param('syncId') syncId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.syncService.listRuns(syncId, user);
  }
}
