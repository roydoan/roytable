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
import {
  AddWorkspaceMemberDto,
  CreateWorkspaceDto,
  UpdateWorkspaceDto,
  UpdateWorkspaceMemberDto,
} from './dto/workspace.dto';
import { WorkspacesService } from './workspaces.service';

@ApiTags('Workspaces')
@ApiBearerAuth()
@ApiSecurity('xc-token')
@UseGuards(JwtAuthGuard)
@Controller('api/v1/workspaces')
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Get()
  @ApiOperation({ summary: 'List all workspaces for the authenticated user' })
  list(@CurrentUser() user: AuthenticatedUser) {
    return this.workspacesService.listForUser(user.id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a new workspace' })
  create(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateWorkspaceDto) {
    return this.workspacesService.create(user.id, dto);
  }

  @Get(':wid')
  @ApiOperation({ summary: 'Get workspace details' })
  getOne(@Param('wid') wid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.workspacesService.getById(wid, user.id);
  }

  @Patch(':wid')
  @ApiOperation({ summary: 'Update workspace metadata or settings' })
  update(
    @Param('wid') wid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateWorkspaceDto,
  ) {
    return this.workspacesService.update(wid, user.id, dto);
  }

  @Delete(':wid')
  @ApiOperation({ summary: 'Delete a workspace (owner only)' })
  remove(@Param('wid') wid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.workspacesService.remove(wid, user.id);
  }

  @Get(':wid/members')
  @ApiOperation({ summary: 'List workspace members' })
  listMembers(@Param('wid') wid: string, @CurrentUser() user: AuthenticatedUser) {
    return this.workspacesService.listMembers(wid, user.id);
  }

  @Post(':wid/members')
  @ApiOperation({ summary: 'Add an existing local user to the workspace' })
  addMember(
    @Param('wid') wid: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: AddWorkspaceMemberDto,
  ) {
    return this.workspacesService.addMember(wid, user.id, dto);
  }

  @Patch(':wid/members/:memberId')
  @ApiOperation({ summary: 'Update workspace member role' })
  updateMember(
    @Param('wid') wid: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateWorkspaceMemberDto,
  ) {
    return this.workspacesService.updateMember(wid, memberId, user.id, dto);
  }

  @Delete(':wid/members/:memberId')
  @ApiOperation({ summary: 'Remove a workspace member' })
  removeMember(
    @Param('wid') wid: string,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.workspacesService.removeMember(wid, memberId, user.id);
  }
}
