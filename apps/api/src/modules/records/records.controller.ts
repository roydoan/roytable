import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RecordsService } from './records.service';

@ApiTags('Public Data REST API (/api/v3/data) & Active View Queries')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller()
export class RecordsController {
  constructor(private readonly recordsService: RecordsService) {}

  @Get('api/v3/data/:baseId/:tableId/records')
  @ApiOperation({ summary: 'List records with pagination, pg_trgm search, sorting, relations, lookups, rollups & formulas' })
  @ApiQuery({ name: 'page', required: false, example: 1 })
  @ApiQuery({ name: 'pageSize', required: false, example: 25 })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'sort', required: false, example: '-Hours' })
  listV3(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('sort') sort?: string,
    @Query('fields') fields?: string | string[],
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const fieldList = Array.isArray(fields)
      ? fields
      : typeof fields === 'string' && fields
        ? fields.split(',').map((s) => s.trim())
        : undefined;

    return this.recordsService.list(baseId, tableId, user!, {
      page: page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
      offset: offset ? Number(offset) : undefined,
      limit: limit ? Number(limit) : undefined,
      search,
      sort,
      fields: fieldList,
    });
  }

  @Get('api/v3/data/:baseId/:tableId/records/:rowId')
  @ApiOperation({ summary: 'Read a single hydrated record by ID' })
  getOneV3(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Param('rowId') rowId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recordsService.getOne(baseId, tableId, rowId, user);
  }

  @Post('api/v3/data/:baseId/:tableId/records')
  @ApiOperation({ summary: 'Create one record or bulk-create an array of records' })
  createV3(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Body() body: Record<string, any> | Array<Record<string, any>>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recordsService.create(baseId, tableId, user, body);
  }

  @Patch('api/v3/data/:baseId/:tableId/records/:rowId')
  @ApiOperation({ summary: 'Update a record by ID (logs revision history & broadcasts Socket.IO delta)' })
  updateV3(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Param('rowId') rowId: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recordsService.update(baseId, tableId, rowId, user, body);
  }

  @Delete('api/v3/data/:baseId/:tableId/records/:rowId')
  @ApiOperation({ summary: 'Soft-delete a record by ID' })
  deleteV3(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Param('rowId') rowId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recordsService.softDelete(baseId, tableId, rowId, user);
  }

  // ---- ACTIVE VIEW ENDPOINTS (/api/v1/db/data/noco/...) ----
  @Get('api/v1/db/data/noco/:baseId/:tableId/views/:viewId')
  @ApiOperation({ summary: 'Query view records with Filter Groups, Sorts, 1-5 Level Groups, Row/Cell Colors & Aggregations' })
  listByView(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Param('viewId') viewId: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.recordsService.listByView(baseId, tableId, viewId, user!, {
      offset: offset ? Number(offset) : 0,
      limit: limit ? Number(limit) : 500,
      search,
    });
  }

  @Get('api/v1/db/data/noco/:baseId/:tableId/views/:viewId/groupby')
  @ApiOperation({ summary: 'Return 1-5 level grouped records for a view' })
  async groupByView(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Param('viewId') viewId: string,
    @Query('search') search?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    const res = await this.recordsService.listByView(baseId, tableId, viewId, user!, {
      offset: 0,
      limit: 2000,
      search,
    });
    return { groups: res.meta.groups || [], totalRows: res.pageInfo.totalRows };
  }

  @Get('api/v1/db/calendar-data/noco/:baseId/:tableId/views/:viewId')
  @ApiOperation({ summary: 'Query calendar view records within a date range' })
  calendarData(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Param('viewId') viewId: string,
    @Query('from_date') fromDate?: string,
    @Query('to_date') toDate?: string,
    @Query('date_field') dateField?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.recordsService.calendarData(baseId, tableId, viewId, user!, {
      from_date: fromDate,
      to_date: toDate,
      date_field: dateField,
    });
  }

  @Post('api/v1/db/data/noco/:baseId/:tableId/views/:viewId')
  createInView(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recordsService.create(baseId, tableId, user, body);
  }

  @Patch('api/v1/db/data/noco/:baseId/:tableId/:rowId')
  updateV1(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Param('rowId') rowId: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recordsService.update(baseId, tableId, rowId, user, body);
  }

  @Delete('api/v1/db/data/noco/:baseId/:tableId/:rowId')
  deleteV1(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Param('rowId') rowId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.recordsService.softDelete(baseId, tableId, rowId, user);
  }

  @Get('api/v1/db/data/noco/:baseId/:tableId/records')
  @ApiOperation({ summary: 'v1 compatibility alias for listing table records' })
  listV1(
    @Param('baseId') baseId: string,
    @Param('tableId') tableId: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('sort') sort?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.recordsService.list(baseId, tableId, user!, {
      offset: offset ? Number(offset) : 0,
      limit: limit ? Number(limit) : 100,
      search,
      sort,
    });
  }
}
