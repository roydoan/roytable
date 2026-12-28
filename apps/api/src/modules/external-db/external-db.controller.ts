import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { ExternalDbConnectionInput } from '@nc/shared';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ExternalDbService } from './external-db.service';

@ApiTags('External Database Connector (PG, MySQL, SQLite, MSSQL)')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1/bases/:bid/data-sources')
export class ExternalDbController {
  constructor(private readonly externalDb: ExternalDbService) {}

  @Get()
  @ApiOperation({ summary: 'List all data sources attached to a base' })
  list(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.externalDb.listByBase(bid, user);
  }

  @Post('test')
  @ApiOperation({ summary: 'Test live connection to PostgreSQL, MySQL, SQLite, or MSSQL with SSL mode' })
  test(
    @Param('bid') bid: string,
    @Body() body: ExternalDbConnectionInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.externalDb.testConnection(bid, user, body);
  }

  @Post()
  @ApiOperation({ summary: 'Attach an external database (AES-256-GCM encrypted) and run initial schema sync' })
  create(
    @Param('bid') bid: string,
    @Body() body: ExternalDbConnectionInput,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.externalDb.createDataSource(bid, user, body);
  }

  @Post(':sourceId/sync')
  @ApiOperation({ summary: 'Safe schema sync preserving existing links, primary keys, field IDs & views' })
  sync(
    @Param('bid') bid: string,
    @Param('sourceId') sourceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.externalDb.syncSchema(bid, sourceId, user);
  }

  @Delete(':sourceId')
  @ApiOperation({ summary: 'Detach an external database data source cleanly (does not drop external tables)' })
  remove(
    @Param('bid') bid: string,
    @Param('sourceId') sourceId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.externalDb.deleteDataSource(bid, sourceId, user);
  }
}
