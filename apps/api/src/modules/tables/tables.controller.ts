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
import { CreateTableDto, UpdateTableDto } from './dto/table.dto';
import { TablesService } from './tables.service';

@ApiTags('Tables (Dynamic DDL)')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class TablesController {
  constructor(private readonly tablesService: TablesService) {}

  @Get('bases/:bid/tables')
  @ApiOperation({ summary: 'List all tables (with fields & views) in a project/base' })
  list(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tablesService.listByBase(bid, user.id);
  }

  @Post('bases/:bid/tables')
  @ApiOperation({ summary: 'Create a new table + physical PostgreSQL table in proj_<baseId>' })
  create(
    @Param('bid') bid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateTableDto,
  ) {
    return this.tablesService.create(bid, user.id, dto);
  }

  @Get('tables/:tid')
  @ApiOperation({ summary: 'Get table metadata, fields, views, and relations' })
  getOne(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tablesService.getById(tid, user.id);
  }

  @Patch('tables/:tid')
  @ApiOperation({ summary: 'Update table title, description, or display value field' })
  update(
    @Param('tid') tid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateTableDto,
  ) {
    return this.tablesService.update(tid, user.id, dto);
  }

  @Delete('tables/:tid')
  @ApiOperation({ summary: 'Drop table metadata and physical PostgreSQL table' })
  remove(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.tablesService.remove(tid, user.id);
  }
}
