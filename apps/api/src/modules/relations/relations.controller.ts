import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateRelationDto, LinkRecordsDto } from './dto/relation.dto';
import { RelationsService } from './relations.service';

@ApiTags('Relations & ERD')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class RelationsController {
  constructor(private readonly relationsService: RelationsService) {}

  @Get('bases/:bid/relations')
  @ApiOperation({ summary: 'List all relations in a base' })
  list(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.relationsService.listByBase(bid, user.id);
  }

  @Post('bases/:bid/relations')
  @ApiOperation({ summary: 'Create a 1:1, 1:M, M:1, or M:M relation with real SQL FK/junction' })
  create(
    @Param('bid') bid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateRelationDto,
  ) {
    return this.relationsService.createRelation(bid, user.id, dto);
  }

  @Delete('relations/:relId')
  @ApiOperation({ summary: 'Delete a relation and its paired LinkToAnotherRecord fields' })
  remove(@Param('relId') relId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.relationsService.deleteRelation(relId, user.id);
  }

  @Get('bases/:bid/erd')
  @ApiOperation({ summary: 'Get ERD graph (nodes = tables/fields, edges = relations)' })
  erd(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.relationsService.getErdGraph(bid, user.id);
  }

  @Post('tables/:tid/records/:rowId/links/:fieldId')
  @ApiOperation({ summary: 'Link target record IDs to a record via a LinkToAnotherRecord field' })
  linkRecords(
    @Param('tid') tid: string,
    @Param('rowId') rowId: string,
    @Param('fieldId') fieldId: string,
    @Body() dto: LinkRecordsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relationsService.linkRecords(tid, rowId, fieldId, dto.targetRowIds, user.id);
  }

  @Delete('tables/:tid/records/:rowId/links/:fieldId')
  @ApiOperation({ summary: 'Unlink target record IDs from a record' })
  unlinkRecords(
    @Param('tid') tid: string,
    @Param('rowId') rowId: string,
    @Param('fieldId') fieldId: string,
    @Body() dto: LinkRecordsDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.relationsService.unlinkRecords(tid, rowId, fieldId, dto.targetRowIds, user.id);
  }
}
