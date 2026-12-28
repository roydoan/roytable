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
import { BasesService } from './bases.service';
import {
  CreateBaseDto,
  CreateSidebarSectionDto,
  UpdateBaseDto,
  UpdateSidebarSectionDto,
} from './dto/base.dto';

@ApiTags('Projects / Bases & Sidebar Folders')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class BasesController {
  constructor(private readonly basesService: BasesService) {}

  @Get('bases')
  @ApiOperation({ summary: 'List all active projects/bases across all workspaces for the user' })
  listAll(@CurrentUser() user: AuthenticatedUser) {
    return this.basesService.listAllForUser(user);
  }

  @Get('bases/trash')
  @ApiOperation({ summary: 'List soft-deleted projects/bases in Trash for the user' })
  listTrash(@CurrentUser() user: AuthenticatedUser) {
    return this.basesService.listTrashedForUser(user);
  }

  @Get('workspaces/:wid/bases')
  @ApiOperation({ summary: 'List active projects/bases in a workspace' })
  listByWorkspace(@Param('wid') wid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.basesService.listByWorkspace(wid, user);
  }

  @Post('workspaces/:wid/bases')
  @ApiOperation({ summary: 'Create a new project/base in a workspace' })
  create(
    @Param('wid') wid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateBaseDto,
  ) {
    return this.basesService.create(wid, user.id, dto);
  }

  @Get('bases/:bid')
  @ApiOperation({ summary: 'Get project/base details' })
  getOne(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.basesService.getById(bid, user, true);
  }

  @Get('db/meta/projects/:bid')
  @ApiOperation({ summary: 'RoyTable alias for project/base metadata' })
  getOneCompat(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.basesService.getById(bid, user, true);
  }

  @Patch('bases/:bid')
  @ApiOperation({ summary: 'Update project/base title, workspace, star, icon, color, or settings' })
  update(
    @Param('bid') bid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateBaseDto,
  ) {
    return this.basesService.update(bid, user.id, dto);
  }

  @Post('bases/:bid/duplicate')
  @ApiOperation({ summary: 'Duplicate a project/base (tables, fields, views, and records)' })
  duplicate(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.basesService.duplicate(bid, user.id);
  }

  @Post('bases/:bid/restore')
  @ApiOperation({ summary: 'Restore a soft-deleted project/base from Trash' })
  restore(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.basesService.restore(bid, user.id);
  }

  @Delete('bases/:bid/permanent')
  @ApiOperation({ summary: 'Permanently delete a project/base and drop its physical schema' })
  permanentDelete(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.basesService.permanentDelete(bid, user.id);
  }

  @Delete('bases/:bid')
  @ApiOperation({ summary: 'Soft-delete a project/base (move to Trash)' })
  remove(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.basesService.softDelete(bid, user.id);
  }

  @Get('bases/:bid/sections')
  @ApiOperation({ summary: 'List sidebar folders and items for a project/base' })
  listSections(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.basesService.listSections(bid, user.id);
  }

  @Post('bases/:bid/sections')
  @ApiOperation({ summary: 'Create a sidebar folder or item (table/document/dashboard/sync)' })
  createSection(
    @Param('bid') bid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSidebarSectionDto,
  ) {
    return this.basesService.createSection(bid, user.id, dto);
  }

  @Patch('bases/:bid/sections/:sectionId')
  @ApiOperation({ summary: 'Rename, reorder, or move a sidebar folder/item' })
  updateSection(
    @Param('bid') bid: string,
    @Param('sectionId') sectionId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSidebarSectionDto,
  ) {
    return this.basesService.updateSection(bid, sectionId, user.id, dto);
  }

  @Delete('bases/:bid/sections/:sectionId')
  @ApiOperation({ summary: 'Delete a sidebar folder/item' })
  deleteSection(
    @Param('bid') bid: string,
    @Param('sectionId') sectionId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.basesService.deleteSection(bid, sectionId, user.id);
  }
}
