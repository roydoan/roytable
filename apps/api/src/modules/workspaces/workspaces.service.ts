import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateShortId, slugify } from '@nc/shared';
import { DatabaseService } from '../../database/database.service';
import {
  AddWorkspaceMemberDto,
  CreateWorkspaceDto,
  UpdateWorkspaceDto,
  UpdateWorkspaceMemberDto,
} from './dto/workspace.dto';

@Injectable()
export class WorkspacesService {
  constructor(private readonly db: DatabaseService) {}

  async assertMembership(workspaceId: string, userId: string) {
    const member = await this.db
      .meta('workspace_members')
      .where({ workspace_id: workspaceId, user_id: userId })
      .first();
    if (!member) {
      if ((process.env.AUTH_MODE || 'local').toLowerCase() !== 'team') {
        const user = await this.db.meta('users').where({ id: userId }).first();
        if (user?.is_super_admin) {
          return { workspace_id: workspaceId, user_id: userId, role: 'owner' };
        }
      }
      throw new ForbiddenException('You do not have access to this workspace');
    }
    return member;
  }

  async listForUser(userId: string) {
    const rows = await this.db.knex
      .select(
        'w.*',
        'wm.role as role',
        this.db.knex.raw(
          '(SELECT COUNT(*)::int FROM _nc_meta.bases b WHERE b.workspace_id = w.id AND b.deleted_at IS NULL) as bases_count',
        ),
        this.db.knex.raw(
          '(SELECT COUNT(*)::int FROM _nc_meta.workspace_members m WHERE m.workspace_id = w.id) as members_count',
        ),
      )
      .from('_nc_meta.workspaces as w')
      .innerJoin('_nc_meta.workspace_members as wm', 'w.id', 'wm.workspace_id')
      .where('wm.user_id', userId)
      .orderBy('w.created_at', 'asc');
    return rows;
  }

  async getById(workspaceId: string, userId: string) {
    const member = await this.assertMembership(workspaceId, userId);
    const workspace = await this.db.meta('workspaces').where({ id: workspaceId }).first();
    if (!workspace) {
      throw new NotFoundException('Workspace not found');
    }
    const basesCount = await this.db
      .meta('bases')
      .where({ workspace_id: workspaceId })
      .whereNull('deleted_at')
      .count<{ count: string }>('* as count')
      .first();
    const membersCount = await this.db
      .meta('workspace_members')
      .where({ workspace_id: workspaceId })
      .count<{ count: string }>('* as count')
      .first();

    return {
      ...workspace,
      role: member.role,
      bases_count: Number(basesCount?.count || 0),
      members_count: Number(membersCount?.count || 0),
    };
  }

  async create(userId: string, dto: CreateWorkspaceDto) {
    const wsId = generateShortId('ws', 8);
    const baseSlug = slugify(dto.slug || dto.title);
    const existingSlug = await this.db.meta('workspaces').where({ slug: baseSlug }).first();
    const slug = existingSlug ? `${baseSlug}-${wsId.slice(-4)}` : baseSlug;

    const [workspace] = await this.db
      .meta('workspaces')
      .insert({
        id: wsId,
        title: dto.title.trim(),
        slug,
        logo_url: dto.logo_url ?? null,
        settings_json: dto.settings_json ?? {},
        created_by: userId,
      })
      .returning('*');

    await this.db.meta('workspace_members').insert({
      id: generateShortId('wm'),
      workspace_id: wsId,
      user_id: userId,
      role: 'owner',
    });

    return {
      ...workspace,
      role: 'owner',
      bases_count: 0,
      members_count: 1,
    };
  }

  async update(workspaceId: string, userId: string, dto: UpdateWorkspaceDto) {
    await this.assertMembership(workspaceId, userId);
    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.logo_url !== undefined) patch.logo_url = dto.logo_url;
    if (dto.is_starred !== undefined) patch.is_starred = Boolean(dto.is_starred);
    if (dto.settings_json !== undefined) patch.settings_json = dto.settings_json;

    const [updated] = await this.db
      .meta('workspaces')
      .where({ id: workspaceId })
      .update(patch)
      .returning('*');
    if (!updated) throw new NotFoundException('Workspace not found');
    return updated;
  }

  async remove(workspaceId: string, userId: string) {
    const member = await this.assertMembership(workspaceId, userId);
    if (member.role !== 'owner') {
      throw new ForbiddenException('Only workspace owners can delete a workspace');
    }
    const userWorkspaces = await this.listForUser(userId);
    if (userWorkspaces.length <= 1) {
      throw new BadRequestException('Cannot delete your last remaining workspace');
    }
    const deleted = await this.db.meta('workspaces').where({ id: workspaceId }).del();
    if (!deleted) throw new NotFoundException('Workspace not found');
    return { deleted: true, id: workspaceId };
  }

  async listMembers(workspaceId: string, userId: string) {
    await this.assertMembership(workspaceId, userId);
    return this.db.knex
      .select(
        'wm.id',
        'wm.workspace_id',
        'wm.user_id',
        'wm.role',
        'wm.joined_at',
        'u.email',
        'u.display_name',
        'u.avatar_url',
      )
      .from('_nc_meta.workspace_members as wm')
      .innerJoin('_nc_meta.users as u', 'wm.user_id', 'u.id')
      .where('wm.workspace_id', workspaceId)
      .orderBy('wm.joined_at', 'asc');
  }

  async addMember(workspaceId: string, userId: string, dto: AddWorkspaceMemberDto) {
    await this.assertMembership(workspaceId, userId);
    const email = dto.email.trim().toLowerCase();
    const targetUser = await this.db.meta('users').where({ email }).first();
    if (!targetUser) {
      throw new NotFoundException(`No local user found with email ${email}`);
    }

    const exists = await this.db
      .meta('workspace_members')
      .where({ workspace_id: workspaceId, user_id: targetUser.id })
      .first();
    if (exists) {
      throw new ConflictException('User is already a member of this workspace');
    }

    const [created] = await this.db
      .meta('workspace_members')
      .insert({
        id: generateShortId('wm'),
        workspace_id: workspaceId,
        user_id: targetUser.id,
        role: dto.role || 'editor',
      })
      .returning('*');

    return {
      ...created,
      email: targetUser.email,
      display_name: targetUser.display_name,
      avatar_url: targetUser.avatar_url,
    };
  }

  async updateMember(
    workspaceId: string,
    memberId: string,
    userId: string,
    dto: UpdateWorkspaceMemberDto,
  ) {
    await this.assertMembership(workspaceId, userId);
    const [updated] = await this.db
      .meta('workspace_members')
      .where({ id: memberId, workspace_id: workspaceId })
      .update({ role: dto.role })
      .returning('*');
    if (!updated) throw new NotFoundException('Workspace member not found');
    return updated;
  }

  async removeMember(workspaceId: string, memberId: string, userId: string) {
    await this.assertMembership(workspaceId, userId);
    const deleted = await this.db
      .meta('workspace_members')
      .where({ id: memberId, workspace_id: workspaceId })
      .del();
    if (!deleted) throw new NotFoundException('Workspace member not found');
    return { deleted: true, id: memberId };
  }
}
