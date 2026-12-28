import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Phase3Service } from './phase3.service';

@ApiTags('Phase 3: Timeline, Gantt, Forms, Public Sharing, Bookmarks & Templates')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class Phase3Controller {
  constructor(private readonly phase3: Phase3Service) {}

  // ---- M3.1: Timeline Resource Allocation / Utilization ----
  @Post('views/:vid/timeline/utilization')
  @ApiOperation({ summary: 'Compute per-resource utilization with working days, time-off table & shared tasks' })
  timelineUtilization(
    @Param('vid') vid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.computeTimelineUtilization(vid, user, body || {});
  }

  // ---- M3.2: Gantt Date Dependencies & Auto-Cascade ----
  @Get('tables/:tid/date-dependencies')
  @ApiOperation({ summary: 'Get table Date Dependencies configuration' })
  getDateDeps(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.getDateDependencyConfig(tid, user.id);
  }

  @Put('tables/:tid/date-dependencies')
  @ApiOperation({ summary: 'Save table Date Dependencies configuration' })
  upsertDateDeps(
    @Param('tid') tid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.upsertDateDependencyConfig(tid, user.id, body || {});
  }

  @Get('tables/:tid/task-dependencies')
  @ApiOperation({ summary: 'List task dependency links (FS/SS/FF/SF) for Gantt View' })
  listTaskDeps(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.listTaskDependencies(tid, user.id);
  }

  @Post('tables/:tid/task-dependencies')
  @ApiOperation({ summary: 'Create or update a task dependency edge' })
  createTaskDep(
    @Param('tid') tid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.createTaskDependency(tid, user.id, body);
  }

  @Delete('task-dependencies/:id')
  @ApiOperation({ summary: 'Delete a task dependency edge' })
  deleteTaskDep(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.deleteTaskDependency(id, user.id);
  }

  @Post('tables/:tid/gantt/reschedule')
  @ApiOperation({ summary: 'Move/resize a Gantt task and auto-cascade dependent downstream tasks' })
  rescheduleGantt(
    @Param('tid') tid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.rescheduleGanttTask(tid, user.id, body);
  }

  // ---- M3.4: Form View Submit & Email Hook Logs ----
  @Post('views/:vid/form-submit')
  @ApiOperation({ summary: 'Submit a Form View (validates schedule, conditional visibility, input rules & email hook)' })
  submitForm(
    @Param('vid') vid: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.submitFormByViewId(vid, body, user.id);
  }

  @Get('views/:vid/form-email-logs')
  @ApiOperation({ summary: 'List email response hook delivery logs for a Form View' })
  formEmailLogs(@Param('vid') vid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.listFormEmailLogs(vid, user.id);
  }

  // ---- M3.5: Public Share Management (Views & Bases) ----
  @Get('views/:vid/share')
  getSharedView(@Param('vid') vid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.getSharedView(vid, user.id);
  }

  @Post('views/:vid/share')
  upsertSharedView(
    @Param('vid') vid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.upsertSharedView(vid, user.id, body || {});
  }

  @Delete('views/:vid/share')
  deleteSharedView(@Param('vid') vid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.deleteSharedView(vid, user.id);
  }

  @Get('bases/:bid/share')
  getSharedBase(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.getSharedBase(bid, user.id);
  }

  @Post('bases/:bid/share')
  upsertSharedBase(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.upsertSharedBase(bid, user.id, body || {});
  }

  @Delete('bases/:bid/share')
  deleteSharedBase(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.deleteSharedBase(bid, user.id);
  }

  // ---- M3.5: Bookmarks ----
  @Get('bookmarks')
  listBookmarks(@Query('baseId') baseId: string | undefined, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.listBookmarks(user.id, baseId);
  }

  @Post('bookmarks')
  createBookmark(@Body() body: any, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.createBookmark(user.id, body);
  }

  @Delete('bookmarks/:id')
  deleteBookmark(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.deleteBookmark(id, user.id);
  }

  // ---- M3.5: Record Templates ----
  @Get('tables/:tid/templates')
  listTemplates(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.listTemplates(tid, user.id);
  }

  @Post('tables/:tid/templates')
  createTemplate(
    @Param('tid') tid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.createTemplate(tid, user.id, body);
  }

  @Patch('templates/:id')
  updateTemplate(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.updateTemplate(id, user.id, body);
  }

  @Delete('templates/:id')
  deleteTemplate(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.phase3.deleteTemplate(id, user.id);
  }

  @Post('tables/:tid/templates/:templateId/apply')
  applyTemplate(
    @Param('tid') tid: string,
    @Param('templateId') templateId: string,
    @Body() body: Record<string, any>,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.phase3.applyTemplate(tid, templateId, user.id, body || {});
  }
}
