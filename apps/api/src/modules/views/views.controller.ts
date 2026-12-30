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
import { ViewsService } from './views.service';

@ApiTags('Views, Filters, Sorts, Groups & Color Rules')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class ViewsController {
  constructor(private readonly viewsService: ViewsService) {}

  @Get('tables/:tid/views')
  @ApiOperation({ summary: 'List all views for a table' })
  list(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.listByTable(tid, user.id);
  }

  @Post('tables/:tid/views')
  @ApiOperation({ summary: 'Create a Grid, Kanban, Gallery, Calendar, Map, Form, List, Timeline, or Gantt view' })
  create(
    @Param('tid') tid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.createView(tid, user.id, body);
  }

  @Get('views/:vid/config')
  @ApiOperation({ summary: 'Get full view config (view, viewFields, filters, sorts, groups, colorRules)' })
  config(@Param('vid') vid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.getViewConfig(vid, user.id);
  }

  @Patch('views/:vid')
  @ApiOperation({ summary: 'Update view title, row height, expanded record mode, or type meta' })
  update(
    @Param('vid') vid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.updateView(vid, user.id, body);
  }

  @Delete('views/:vid')
  @ApiOperation({ summary: 'Delete a view' })
  remove(@Param('vid') vid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.deleteView(vid, user.id);
  }

  @Post('views/:vid/copy-config')
  @ApiOperation({ summary: 'Copy view configuration (fields, filters, sorts, groups, colors, meta) to another view' })
  copyConfig(
    @Param('vid') vid: string,
    @Body()
    body: {
      targetViewId: string;
      copyFields?: boolean;
      copyFilters?: boolean;
      copySorts?: boolean;
      copyGroups?: boolean;
      copyColorRules?: boolean;
      copyMeta?: boolean;
    },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.copyViewConfig(vid, body.targetViewId, user.id, body);
  }

  @Post('views/:vid/duplicate')
  @ApiOperation({ summary: 'Duplicate a view along with its full configuration' })
  duplicate(
    @Param('vid') vid: string,
    @Body() body: { title?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.duplicateView(vid, user.id, body?.title);
  }

  @Get('tables/:tid/view-folders')
  @ApiOperation({ summary: 'List view folders for a table' })
  listFolders(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.listViewFolders(tid, user.id);
  }

  @Post('tables/:tid/view-folders')
  @ApiOperation({ summary: 'Create a view folder inside a table' })
  createFolder(
    @Param('tid') tid: string,
    @Body() body: { title: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.createViewFolder(tid, user.id, body?.title);
  }

  @Patch('view-folders/:id')
  @ApiOperation({ summary: 'Rename, reorder, or collapse/expand a view folder (section)' })
  updateFolder(
    @Param('id') id: string,
    @Body() body: { title?: string; order_index?: number; is_collapsed?: boolean },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.updateViewFolder(id, user.id, body);
  }

  @Delete('view-folders/:id')
  @ApiOperation({ summary: 'Delete a view folder (unassigns views cleanly)' })
  deleteFolder(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.deleteViewFolder(id, user.id);
  }

  @Patch('views/:vid/fields/:fid')
  @ApiOperation({ summary: 'Update view field visibility, width, frozen state, order, or footer aggregation' })
  updateViewField(
    @Param('vid') vid: string,
    @Param('fid') fid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.updateViewField(vid, fid, user.id, body);
  }

  @Post('views/:vid/filters')
  @ApiOperation({ summary: 'Create a filter or nested filter group' })
  createFilter(
    @Param('vid') vid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.createFilter(vid, user.id, body);
  }

  @Patch('filters/:id')
  updateFilter(@Param('id') id: string, @Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.updateFilter(id, user.id, body);
  }

  @Delete('filters/:id')
  deleteFilter(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.deleteFilter(id, user.id);
  }

  @Post('views/:vid/sorts')
  createSort(@Param('vid') vid: string, @Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.createSort(vid, user.id, body);
  }

  @Patch('sorts/:id')
  updateSort(@Param('id') id: string, @Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.updateSort(id, user.id, body);
  }

  @Delete('sorts/:id')
  deleteSort(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.deleteSort(id, user.id);
  }

  @Post('views/:vid/groups')
  createGroup(@Param('vid') vid: string, @Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.createGroup(vid, user.id, body);
  }

  @Patch('groups/:id')
  updateGroup(@Param('id') id: string, @Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.updateGroup(id, user.id, body);
  }

  @Delete('groups/:id')
  deleteGroup(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.deleteGroup(id, user.id);
  }

  @Post('views/:vid/color-rules')
  createColorRule(
    @Param('vid') vid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.createColorRule(vid, user.id, body);
  }

  @Patch('color-rules/:id')
  updateColorRule(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.viewsService.updateColorRule(id, user.id, body);
  }

  @Delete('color-rules/:id')
  deleteColorRule(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.viewsService.deleteColorRule(id, user.id);
  }
}
