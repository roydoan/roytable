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
import { ApiBearerAuth, ApiOperation, ApiSecurity, ApiTags } from '@nestjs/swagger';
import type { PermissionResourceType } from '@nc/shared';
import { CurrentUser, type AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { EnterpriseService } from './enterprise.service';

@ApiTags('Phase 4: Granular ACL, RLS, Teams Hierarchy, Audit Logs, Snapshots, Trash & Super-Admin')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1')
export class EnterpriseController {
  constructor(private readonly enterprise: EnterpriseService) {}

  // ---- M4.1: Base Members (Private Projects Allow-List) ----
  @Get('bases/:bid/members')
  @ApiOperation({ summary: 'List explicit base/private project members and teams' })
  listBaseMembers(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.listBaseMembers(bid, user);
  }

  @Post('bases/:bid/members')
  @ApiOperation({ summary: 'Add or update a user or team member on a base / private project' })
  addBaseMember(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.addBaseMember(bid, user, body || {});
  }

  @Delete('bases/:bid/members/:memberId')
  removeBaseMember(
    @Param('bid') bid: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.removeBaseMember(bid, memberId, user);
  }

  // ---- M4.1: Granular Permissions (Table, Field, View, Dashboard, Doc) ----
  @Get('bases/:bid/permissions')
  @ApiOperation({ summary: 'List granular ACL rules for a base' })
  listPermissions(
    @Param('bid') bid: string,
    @Query('resource_type') resourceType: PermissionResourceType | undefined,
    @Query('resource_id') resourceId: string | undefined,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.listPermissions(bid, user, resourceType, resourceId);
  }

  @Post('bases/:bid/permissions')
  @ApiOperation({ summary: 'Upsert a granular ACL rule (table, field, view, dashboard, or document)' })
  upsertPermission(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.upsertPermission(bid, user, body);
  }

  @Delete('permissions/:id')
  deletePermission(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.deletePermission(id, user);
  }

  // ---- M4.2: Row-Level Security (RLS) Policies ----
  @Get('tables/:tid/rls-policies')
  @ApiOperation({ summary: 'List Row-Level Security policies for a table' })
  listRls(@Param('tid') tid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.listRlsPolicies(tid, user);
  }

  @Post('tables/:tid/rls-policies')
  @ApiOperation({ summary: 'Create an RLS policy supporting $currentUser and $currentUserTeams' })
  createRls(
    @Param('tid') tid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.createRlsPolicy(tid, user, body);
  }

  @Patch('rls-policies/:id')
  updateRls(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.updateRlsPolicy(id, user, body);
  }

  @Delete('rls-policies/:id')
  deleteRls(@Param('id') id: string, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.deleteRlsPolicy(id, user);
  }

  // ---- M4.3: Teams & Teams Hierarchy ----
  @Get('workspaces/:wid/teams')
  @ApiOperation({ summary: 'List workspace teams as both flat list and nested parent/child hierarchy tree' })
  listTeams(@Param('wid') wid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.listTeams(wid, user);
  }

  @Post('workspaces/:wid/teams')
  @ApiOperation({ summary: 'Create a team or sub-team (with optional parent_team_id)' })
  createTeam(
    @Param('wid') wid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.createTeam(wid, user, body);
  }

  @Patch('teams/:teamId')
  updateTeam(
    @Param('teamId') teamId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.updateTeam(teamId, user, body);
  }

  @Delete('teams/:teamId')
  deleteTeam(@Param('teamId') teamId: string, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.deleteTeam(teamId, user);
  }

  @Post('teams/:teamId/members')
  addTeamMember(
    @Param('teamId') teamId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.addTeamMember(teamId, user, body);
  }

  @Delete('teams/:teamId/members/:userId')
  removeTeamMember(
    @Param('teamId') teamId: string,
    @Param('userId') memberUserId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.removeTeamMember(teamId, memberUserId, user);
  }

  // ---- M4.3: Workspace Audit Logs ----
  @Get('workspaces/:wid/audit-logs')
  @ApiOperation({ summary: 'Search & filter workspace audit logs across auth, ACL, schema, record, share & token events' })
  listAuditLogs(
    @Param('wid') wid: string,
    @Query('baseId') baseId?: string,
    @Query('category') category?: string,
    @Query('action') action?: string,
    @Query('actorId') actorId?: string,
    @Query('search') search?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @CurrentUser() user?: AuthenticatedUser,
  ) {
    return this.enterprise.listWorkspaceAuditLogs(wid, user!, {
      baseId,
      category,
      action,
      actorId,
      search,
      from,
      to,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }

  // ---- M4.3: Project Snapshots (Backup & Point-in-Time Restore) ----
  @Get('bases/:bid/snapshots')
  listSnapshots(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.listSnapshots(bid, user);
  }

  @Post('bases/:bid/snapshots')
  @ApiOperation({ summary: 'Create a point-in-time snapshot of base schema, views, ACL/RLS & live records' })
  createSnapshot(
    @Param('bid') bid: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.createSnapshot(bid, user, body || {});
  }

  @Post('bases/:bid/snapshots/:snapshotId/restore')
  @ApiOperation({ summary: 'Restore base schema & live table data to a point-in-time snapshot' })
  restoreSnapshot(
    @Param('bid') bid: string,
    @Param('snapshotId') snapshotId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.restoreSnapshot(bid, snapshotId, user);
  }

  @Post('bases/:bid/snapshots/:snapshotId/clone')
  @ApiOperation({ summary: 'Create a new copied base in the same workspace from a snapshot (non-destructive)' })
  cloneFromSnapshot(
    @Param('bid') bid: string,
    @Param('snapshotId') snapshotId: string,
    @Body() body: { title?: string },
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.cloneFromSnapshot(bid, snapshotId, user, body?.title);
  }

  @Delete('bases/:bid/snapshots/:snapshotId')
  deleteSnapshot(
    @Param('bid') bid: string,
    @Param('snapshotId') snapshotId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.deleteSnapshot(bid, snapshotId, user);
  }

  // ---- M4.3: Project Trash (List, Restore, Purge, Empty) ----
  @Get('bases/:bid/trash')
  listTrash(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.listTrash(bid, user);
  }

  @Post('bases/:bid/trash/:itemId/restore')
  restoreTrash(
    @Param('bid') bid: string,
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.restoreTrashItem(bid, itemId, user);
  }

  @Delete('bases/:bid/trash/:itemId')
  purgeTrash(
    @Param('bid') bid: string,
    @Param('itemId') itemId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.purgeTrashItem(bid, itemId, user);
  }

  @Post('bases/:bid/trash/empty')
  emptyTrash(@Param('bid') bid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.emptyTrash(bid, user);
  }

  // ---- M4.3: Super-Admin Panel ----
  @Get('admin/overview')
  @ApiOperation({ summary: 'Super-Admin instance overview & unlocked enterprise limits' })
  adminOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.getAdminOverview(user);
  }

  @Get('admin/users')
  adminUsers(@CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.listAdminUsers(user);
  }

  @Patch('admin/users/:userId')
  adminUpdateUser(
    @Param('userId') userId: string,
    @Body() body: any,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.enterprise.updateAdminUser(userId, user, body || {});
  }

  @Get('admin/workspaces')
  adminWorkspaces(@CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.listAdminWorkspaces(user);
  }

  @Get('admin/audit-logs')
  adminAuditLogs(@Query() query: Record<string, any>, @CurrentUser() user: AuthenticatedUser) {
    return this.enterprise.listAdminAuditLogs(user, query);
  }
}
