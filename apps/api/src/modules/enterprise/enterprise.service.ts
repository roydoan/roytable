import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  generateShortId,
  type PermissionResourceType,
  type PermissionSubjectType,
  type RlsAction,
  type RlsFilterTree,
  type SuperAdminOverviewDto,
  type WorkspaceRole,
} from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { DdlService } from '../datasources/ddl.service';
import { AuditService } from '../security/audit.service';
import { SecurityService } from '../security/security.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

@Injectable()
export class EnterpriseService {
  constructor(
    private readonly db: DatabaseService,
    private readonly ddl: DdlService,
    private readonly workspacesService: WorkspacesService,
    private readonly security: SecurityService,
    private readonly audit: AuditService,
  ) {}

  // ==========================================================================
  // M4.1 — BASE MEMBERS (PRIVATE PROJECTS ALLOW-LIST) & GRANULAR ACL
  // ==========================================================================

  async listBaseMembers(baseId: string, user: AuthenticatedUser) {
    await this.security.resolveBaseAccess(baseId, user);
    const rows = await this.db.knex
      .select(
        'bm.*',
        'u.email as email',
        'u.display_name as display_name',
        't.name as team_name',
      )
      .from('_nc_meta.base_members as bm')
      .leftJoin('_nc_meta.users as u', 'bm.user_id', 'u.id')
      .leftJoin('_nc_meta.teams as t', 'bm.team_id', 't.id')
      .where('bm.base_id', baseId)
      .orderBy('bm.created_at', 'asc');
    return rows;
  }

  async addBaseMember(
    baseId: string,
    user: AuthenticatedUser,
    dto: { email?: string; user_id?: string; team_id?: string; role?: WorkspaceRole },
  ) {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    let targetUserId = dto.user_id ?? null;
    const targetTeamId = dto.team_id ?? null;

    if (!targetUserId && dto.email) {
      const u = await this.db
        .meta('users')
        .where({ email: dto.email.trim().toLowerCase() })
        .first();
      if (!u) throw new NotFoundException(`No user found with email ${dto.email}`);
      targetUserId = u.id;
    }

    if (!targetUserId && !targetTeamId) {
      throw new BadRequestException('Provide either email/user_id or team_id');
    }

    const existing = await this.db
      .meta('base_members')
      .where({
        base_id: baseId,
        ...(targetUserId ? { user_id: targetUserId } : { team_id: targetTeamId }),
      })
      .first();

    const role = dto.role || 'editor';
    let saved: any;
    if (existing) {
      [saved] = await this.db
        .meta('base_members')
        .where({ id: existing.id })
        .update({ role })
        .returning('*');
    } else {
      [saved] = await this.db
        .meta('base_members')
        .insert({
          id: generateShortId('bm'),
          base_id: baseId,
          user_id: targetUserId,
          team_id: targetTeamId,
          role,
        })
        .returning('*');
    }

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'acl',
      action: 'base_member.upsert',
      resourceType: 'base',
      resourceId: baseId,
      metadata: { targetUserId, targetTeamId, role },
    });

    return saved;
  }

  async removeBaseMember(baseId: string, memberId: string, user: AuthenticatedUser) {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    const deleted = await this.db
      .meta('base_members')
      .where({ id: memberId, base_id: baseId })
      .del();
    if (!deleted) throw new NotFoundException('Base member not found');

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'acl',
      action: 'base_member.remove',
      resourceType: 'base_member',
      resourceId: memberId,
    });
    return { deleted: true, id: memberId };
  }

  async listPermissions(
    baseId: string,
    user: AuthenticatedUser,
    resourceType?: PermissionResourceType,
    resourceId?: string,
  ) {
    await this.security.resolveBaseAccess(baseId, user);
    const q = this.db.meta('permissions').where({ base_id: baseId });
    if (resourceType) q.andWhere({ resource_type: resourceType });
    if (resourceId) q.andWhere({ resource_id: resourceId });
    return q.orderBy('updated_at', 'desc');
  }

  async upsertPermission(
    baseId: string,
    user: AuthenticatedUser,
    dto: {
      subject_type: PermissionSubjectType;
      subject_id: string;
      resource_type: PermissionResourceType;
      resource_id: string;
      can_view?: boolean;
      can_create?: boolean;
      can_edit?: boolean;
      can_delete?: boolean;
      can_export?: boolean;
    },
  ) {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    const key = {
      base_id: baseId,
      subject_type: dto.subject_type,
      subject_id: dto.subject_id,
      resource_type: dto.resource_type,
      resource_id: dto.resource_id,
    };
    const existing = await this.db.meta('permissions').where(key).first();
    const flags = {
      can_view: dto.can_view ?? existing?.can_view ?? true,
      can_create: dto.can_create ?? existing?.can_create ?? false,
      can_edit: dto.can_edit ?? existing?.can_edit ?? false,
      can_delete: dto.can_delete ?? existing?.can_delete ?? false,
      can_export: dto.can_export ?? existing?.can_export ?? false,
      updated_at: new Date(),
    };

    let saved: any;
    if (existing) {
      [saved] = await this.db
        .meta('permissions')
        .where({ id: existing.id })
        .update(flags)
        .returning('*');
    } else {
      [saved] = await this.db
        .meta('permissions')
        .insert({
          id: generateShortId('perm'),
          ...key,
          ...flags,
        })
        .returning('*');
    }

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'acl',
      action: 'permission.upsert',
      resourceType: dto.resource_type,
      resourceId: dto.resource_id,
      metadata: { ...key, ...flags },
    });

    return saved;
  }

  async deletePermission(permissionId: string, user: AuthenticatedUser) {
    const existing = await this.db.meta('permissions').where({ id: permissionId }).first();
    if (!existing) throw new NotFoundException('Permission rule not found');
    const ctx = await this.security.assertSchemaWrite(existing.base_id, user);
    await this.db.meta('permissions').where({ id: permissionId }).del();

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId: existing.base_id,
      actorId: user.id,
      actorEmail: user.email,
      category: 'acl',
      action: 'permission.delete',
      resourceType: existing.resource_type,
      resourceId: existing.resource_id,
    });
    return { deleted: true, id: permissionId };
  }

  // ==========================================================================
  // M4.2 — ROW-LEVEL SECURITY (RLS) POLICIES CRUD
  // ==========================================================================

  async listRlsPolicies(tableId: string, user: AuthenticatedUser) {
    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    await this.security.resolveBaseAccess(table.base_id, user);
    return this.db
      .meta('rls_policies')
      .where({ table_id: tableId })
      .orderBy('created_at', 'asc');
  }

  async createRlsPolicy(
    tableId: string,
    user: AuthenticatedUser,
    dto: {
      name?: string;
      subject_type: PermissionSubjectType;
      subject_id: string;
      action: RlsAction;
      filter_tree_json: RlsFilterTree;
      is_enabled?: boolean;
    },
  ) {
    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    const ctx = await this.security.assertSchemaWrite(table.base_id, user, tableId);

    const [created] = await this.db
      .meta('rls_policies')
      .insert({
        id: generateShortId('rls'),
        table_id: tableId,
        name: dto.name?.trim() || `RLS (${dto.action})`,
        subject_type: dto.subject_type || 'role',
        subject_id: dto.subject_id,
        action: dto.action || 'read',
        filter_tree_json: dto.filter_tree_json || { logicalOp: 'and', rules: [] },
        is_enabled: dto.is_enabled ?? true,
      })
      .returning('*');

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId: table.base_id,
      actorId: user.id,
      actorEmail: user.email,
      category: 'rls',
      action: 'rls_policy.create',
      resourceType: 'table',
      resourceId: tableId,
      metadata: { policyId: created.id, subject: `${dto.subject_type}:${dto.subject_id}`, action: dto.action },
    });

    return created;
  }

  async updateRlsPolicy(policyId: string, user: AuthenticatedUser, dto: Record<string, any>) {
    const existing = await this.db.meta('rls_policies').where({ id: policyId }).first();
    if (!existing) throw new NotFoundException('RLS policy not found');
    const table = await this.db.meta('tables').where({ id: existing.table_id }).first();
    const ctx = await this.security.assertSchemaWrite(table.base_id, user, existing.table_id);

    const patch: Record<string, any> = { updated_at: new Date() };
    for (const k of ['name', 'subject_type', 'subject_id', 'action', 'filter_tree_json', 'is_enabled']) {
      if (dto[k] !== undefined) patch[k] = dto[k];
    }

    const [updated] = await this.db
      .meta('rls_policies')
      .where({ id: policyId })
      .update(patch)
      .returning('*');

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId: table.base_id,
      actorId: user.id,
      actorEmail: user.email,
      category: 'rls',
      action: 'rls_policy.update',
      resourceType: 'rls_policy',
      resourceId: policyId,
    });
    return updated;
  }

  async deleteRlsPolicy(policyId: string, user: AuthenticatedUser) {
    const existing = await this.db.meta('rls_policies').where({ id: policyId }).first();
    if (!existing) throw new NotFoundException('RLS policy not found');
    const table = await this.db.meta('tables').where({ id: existing.table_id }).first();
    const ctx = await this.security.assertSchemaWrite(table.base_id, user, existing.table_id);

    await this.db.meta('rls_policies').where({ id: policyId }).del();
    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId: table.base_id,
      actorId: user.id,
      actorEmail: user.email,
      category: 'rls',
      action: 'rls_policy.delete',
      resourceType: 'rls_policy',
      resourceId: policyId,
    });
    return { deleted: true, id: policyId };
  }

  // ==========================================================================
  // M4.3 — TEAMS & TEAMS HIERARCHY
  // ==========================================================================

  async listTeams(workspaceId: string, user: AuthenticatedUser) {
    await this.workspacesService.assertMembership(workspaceId, user.id);
    const teams = await this.db
      .meta('teams')
      .where({ workspace_id: workspaceId })
      .orderBy('created_at', 'asc');
    const teamIds = teams.map((t: any) => t.id);
    const members = teamIds.length
      ? await this.db.knex
          .select('tm.*', 'u.email', 'u.display_name')
          .from('_nc_meta.team_members as tm')
          .innerJoin('_nc_meta.users as u', 'tm.user_id', 'u.id')
          .whereIn('tm.team_id', teamIds)
      : [];

    const enriched = teams.map((t: any) => {
      const tMembers = members.filter((m: any) => m.team_id === t.id);
      return {
        ...t,
        members: tMembers,
        member_count: tMembers.length,
        children: [] as any[],
      };
    });

    const byId = new Map<string, any>(enriched.map((t: any) => [t.id, t]));
    const tree: any[] = [];
    for (const t of enriched) {
      if (t.parent_team_id && byId.has(t.parent_team_id)) {
        byId.get(t.parent_team_id).children.push(t);
      } else {
        tree.push(t);
      }
    }

    return { teams: enriched, tree };
  }

  async createTeam(
    workspaceId: string,
    user: AuthenticatedUser,
    dto: { name: string; description?: string; parent_team_id?: string | null; default_role?: WorkspaceRole },
  ) {
    await this.workspacesService.assertMembership(workspaceId, user.id);
    if (!dto.name?.trim()) throw new BadRequestException('Team name is required');

    if (dto.parent_team_id) {
      const parent = await this.db
        .meta('teams')
        .where({ id: dto.parent_team_id, workspace_id: workspaceId })
        .first();
      if (!parent) throw new NotFoundException('Parent team not found in this workspace');
    }

    const [created] = await this.db
      .meta('teams')
      .insert({
        id: generateShortId('tm'),
        workspace_id: workspaceId,
        parent_team_id: dto.parent_team_id ?? null,
        name: dto.name.trim(),
        description: dto.description || null,
        default_role: dto.default_role || 'editor',
      })
      .returning('*');

    await this.audit.log({
      workspaceId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'team',
      action: 'team.create',
      resourceType: 'team',
      resourceId: created.id,
      metadata: { name: created.name, parent_team_id: created.parent_team_id },
    });

    return { ...created, members: [], member_count: 0 };
  }

  async updateTeam(
    teamId: string,
    user: AuthenticatedUser,
    dto: { name?: string; description?: string; parent_team_id?: string | null; default_role?: WorkspaceRole },
  ) {
    const team = await this.db.meta('teams').where({ id: teamId }).first();
    if (!team) throw new NotFoundException('Team not found');
    await this.workspacesService.assertMembership(team.workspace_id, user.id);

    if (dto.parent_team_id === teamId) {
      throw new BadRequestException('A team cannot be its own parent');
    }

    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.name !== undefined) patch.name = dto.name.trim();
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.parent_team_id !== undefined) patch.parent_team_id = dto.parent_team_id;
    if (dto.default_role !== undefined) patch.default_role = dto.default_role;

    const [updated] = await this.db.meta('teams').where({ id: teamId }).update(patch).returning('*');
    return updated;
  }

  async deleteTeam(teamId: string, user: AuthenticatedUser) {
    const team = await this.db.meta('teams').where({ id: teamId }).first();
    if (!team) throw new NotFoundException('Team not found');
    await this.workspacesService.assertMembership(team.workspace_id, user.id);
    await this.db.meta('teams').where({ id: teamId }).del();

    await this.audit.log({
      workspaceId: team.workspace_id,
      actorId: user.id,
      actorEmail: user.email,
      category: 'team',
      action: 'team.delete',
      resourceType: 'team',
      resourceId: teamId,
    });
    return { deleted: true, id: teamId };
  }

  async addTeamMember(
    teamId: string,
    user: AuthenticatedUser,
    dto: { email?: string; user_id?: string; role?: string },
  ) {
    const team = await this.db.meta('teams').where({ id: teamId }).first();
    if (!team) throw new NotFoundException('Team not found');
    await this.workspacesService.assertMembership(team.workspace_id, user.id);

    let targetUserId = dto.user_id;
    if (!targetUserId && dto.email) {
      const u = await this.db
        .meta('users')
        .where({ email: dto.email.trim().toLowerCase() })
        .first();
      if (!u) throw new NotFoundException(`No local user found with email ${dto.email}`);
      targetUserId = u.id;
    }
    if (!targetUserId) throw new BadRequestException('email or user_id is required');

    const exists = await this.db
      .meta('team_members')
      .where({ team_id: teamId, user_id: targetUserId })
      .first();
    if (exists) throw new ConflictException('User is already a member of this team');

    const [created] = await this.db
      .meta('team_members')
      .insert({
        id: generateShortId('tmm'),
        team_id: teamId,
        user_id: targetUserId,
        role: dto.role || 'member',
      })
      .returning('*');

    await this.audit.log({
      workspaceId: team.workspace_id,
      actorId: user.id,
      actorEmail: user.email,
      category: 'team',
      action: 'team_member.add',
      resourceType: 'team',
      resourceId: teamId,
      metadata: { targetUserId },
    });

    return created;
  }

  async removeTeamMember(teamId: string, memberUserId: string, user: AuthenticatedUser) {
    const team = await this.db.meta('teams').where({ id: teamId }).first();
    if (!team) throw new NotFoundException('Team not found');
    await this.workspacesService.assertMembership(team.workspace_id, user.id);
    await this.db
      .meta('team_members')
      .where({ team_id: teamId, user_id: memberUserId })
      .del();
    return { deleted: true, team_id: teamId, user_id: memberUserId };
  }

  // ==========================================================================
  // M4.3 — WORKSPACE AUDIT LOGS
  // ==========================================================================

  async listWorkspaceAuditLogs(
    workspaceId: string,
    user: AuthenticatedUser,
    query: {
      baseId?: string;
      category?: string;
      action?: string;
      actorId?: string;
      search?: string;
      from?: string;
      to?: string;
      limit?: number;
      offset?: number;
    },
  ) {
    await this.workspacesService.assertMembership(workspaceId, user.id);
    return this.audit.query({ workspaceId, ...query });
  }

  // ==========================================================================
  // M4.3 — PROJECT SNAPSHOTS (POINT-IN-TIME BACKUP & RESTORE)
  // ==========================================================================

  async listSnapshots(baseId: string, user: AuthenticatedUser) {
    await this.security.resolveBaseAccess(baseId, user);
    const rows = await this.db
      .meta('snapshots')
      .select('id', 'base_id', 'title', 'description', 'storage_key', 'size_bytes', 'created_by', 'created_at', 'schema_json')
      .where({ base_id: baseId })
      .orderBy('created_at', 'desc');

    return rows.map((r: any) => ({
      id: r.id,
      base_id: r.base_id,
      title: r.title,
      description: r.description,
      storage_key: r.storage_key,
      size_bytes: Number(r.size_bytes || 0),
      table_count: Array.isArray(r.schema_json?.tables) ? r.schema_json.tables.length : 0,
      record_count: Object.values(r.schema_json?.data || {}).reduce(
        (sum: number, arr: any) => sum + (Array.isArray(arr) ? arr.length : 0),
        0,
      ),
      created_by: r.created_by,
      created_at: r.created_at,
    }));
  }

  async createSnapshot(
    baseId: string,
    user: AuthenticatedUser,
    dto: { title?: string; description?: string },
  ) {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    const schema = this.ddl.projectSchemaName(baseId);

    const tables = await this.db
      .meta('tables')
      .where({ base_id: baseId })
      .orderBy('order_index', 'asc');
    const tableIds = tables.map((t: any) => t.id);

    const [fields, relations, views, sidebarSections, permissions] = await Promise.all([
      tableIds.length ? this.db.meta('fields').whereIn('table_id', tableIds) : [],
      tableIds.length
        ? this.db
            .meta('relations')
            .whereIn('source_table_id', tableIds)
            .orWhereIn('target_table_id', tableIds)
        : [],
      tableIds.length ? this.db.meta('views').whereIn('table_id', tableIds) : [],
      this.db.meta('sidebar_sections').where({ base_id: baseId }),
      this.db.meta('permissions').where({ base_id: baseId }),
    ]);

    const viewIds = views.map((v: any) => v.id);
    const [viewFields, viewFilters, viewSorts, viewGroups, viewColorRules, rlsPolicies] =
      await Promise.all([
        viewIds.length ? this.db.meta('view_fields').whereIn('view_id', viewIds) : [],
        viewIds.length ? this.db.meta('view_filters').whereIn('view_id', viewIds) : [],
        viewIds.length ? this.db.meta('view_sorts').whereIn('view_id', viewIds) : [],
        viewIds.length ? this.db.meta('view_groups').whereIn('view_id', viewIds) : [],
        viewIds.length ? this.db.meta('view_color_rules').whereIn('view_id', viewIds) : [],
        tableIds.length ? this.db.meta('rls_policies').whereIn('table_id', tableIds) : [],
      ]);

    // Capture live rows for every internal physical table in proj_<baseId>
    const data: Record<string, any[]> = {};
    for (const tbl of tables) {
      if (tbl.external_schema) continue; // skip external DB tables
      const exists = await this.db.knex.schema.withSchema(schema).hasTable(tbl.table_name);
      if (!exists) continue;
      const rows = await this.db.knex.withSchema(schema).table(tbl.table_name).select('*');
      data[tbl.table_name] = rows;
    }

    // Capture M2M junction tables
    const junctionData: Record<string, any[]> = {};
    for (const rel of relations) {
      if (rel.relation_type === 'mm' && rel.junction_table_name) {
        const exists = await this.db.knex.schema
          .withSchema(schema)
          .hasTable(rel.junction_table_name);
        if (exists) {
          junctionData[rel.junction_table_name] = await this.db.knex
            .withSchema(schema)
            .table(rel.junction_table_name)
            .select('*');
        }
      }
    }

    const bundle = {
      version: 1,
      capturedAt: new Date().toISOString(),
      baseId,
      tables,
      fields,
      relations,
      views,
      viewFields,
      viewFilters,
      viewSorts,
      viewGroups,
      viewColorRules,
      sidebarSections,
      permissions,
      rlsPolicies,
      data,
      junctionData,
    };

    const jsonStr = JSON.stringify(bundle);
    const sizeBytes = Buffer.byteLength(jsonStr, 'utf8');
    const snapId = generateShortId('snp');

    const [created] = await this.db
      .meta('snapshots')
      .insert({
        id: snapId,
        base_id: baseId,
        title: dto.title?.trim() || `Snapshot ${new Date().toISOString().slice(0, 16)}`,
        description: dto.description || null,
        storage_key: `snapshots/${baseId}/${snapId}.json`,
        schema_json: bundle,
        size_bytes: sizeBytes,
        created_by: user.id,
      })
      .returning('*');

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'snapshot',
      action: 'snapshot.create',
      resourceType: 'snapshot',
      resourceId: snapId,
      metadata: {
        title: created.title,
        tables: tables.length,
        sizeBytes,
      },
    });

    return {
      id: created.id,
      base_id: created.base_id,
      title: created.title,
      description: created.description,
      storage_key: created.storage_key,
      size_bytes: sizeBytes,
      table_count: tables.length,
      record_count: Object.values(data).reduce((sum, arr) => sum + arr.length, 0),
      created_by: created.created_by,
      created_at: created.created_at,
    };
  }

  async restoreSnapshot(baseId: string, snapshotId: string, user: AuthenticatedUser) {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    const snap = await this.db
      .meta('snapshots')
      .where({ id: snapshotId, base_id: baseId })
      .first();
    if (!snap) throw new NotFoundException('Snapshot not found');

    const bundle = snap.schema_json || {};
    const schema = this.ddl.projectSchemaName(baseId);
    await this.ddl.ensureProjectSchema(baseId);

    const snapTables: any[] = bundle.tables || [];
    const snapFields: any[] = bundle.fields || [];
    const snapData: Record<string, any[]> = bundle.data || {};
    const snapViews: any[] = bundle.views || [];
    const snapViewFields: any[] = bundle.viewFields || [];

    let tablesRestored = 0;
    let recordsRestored = 0;

    for (const tbl of snapTables) {
      if (tbl.external_schema) continue;

      // 1. Ensure metadata table row exists
      const existingTbl = await this.db.meta('tables').where({ id: tbl.id }).first();
      if (!existingTbl) {
        await this.db.meta('tables').insert(tbl);
      }

      // 2. Ensure physical PostgreSQL table exists
      const hasPhys = await this.db.knex.schema.withSchema(schema).hasTable(tbl.table_name);
      if (!hasPhys) {
        await this.ddl.createPhysicalTable(baseId, tbl.table_name);
      }

      // 3. Ensure all snapshot columns exist in metadata & physical table
      const tFields = snapFields.filter((f) => f.table_id === tbl.id);
      for (const f of tFields) {
        const exF = await this.db.meta('fields').where({ id: f.id }).first();
        if (!exF) {
          await this.db.meta('fields').insert(f);
        }
        if (!this.ddl.isVirtualUidt(f.uidt) && !f.is_system) {
          const hasCol = await this.db.knex.schema
            .withSchema(schema)
            .hasColumn(tbl.table_name, f.column_name);
          if (!hasCol) {
            await this.ddl.addPhysicalColumn(baseId, tbl.table_name, f.column_name, f.uidt, {
              isUnique: f.is_unique,
            });
          }
        }
      }

      // 4. Truncate & restore exact rows (preserving original IDs + resetting sequence)
      await this.db.knex.raw(`TRUNCATE TABLE "${schema}"."${tbl.table_name}" RESTART IDENTITY CASCADE`);
      const rows = snapData[tbl.table_name] || [];
      if (rows.length > 0) {
        for (const r of rows) {
          const cleanRow: Record<string, any> = {};
          for (const [k, v] of Object.entries(r)) {
            cleanRow[k] =
              v !== null && typeof v === 'object' && !(v instanceof Date)
                ? JSON.stringify(v)
                : v;
          }
          await this.db.knex.withSchema(schema).table(tbl.table_name).insert(cleanRow);
          recordsRestored++;
        }
        await this.db.knex.raw(
          `SELECT setval(pg_get_serial_sequence('"${schema}"."${tbl.table_name}"', 'id'), COALESCE((SELECT MAX(id) FROM "${schema}"."${tbl.table_name}"), 1), true)`,
        );
      }
      tablesRestored++;
    }

    // Restore views & view_fields if missing
    for (const vw of snapViews) {
      const exV = await this.db.meta('views').where({ id: vw.id }).first();
      if (!exV) await this.db.meta('views').insert(vw).catch(() => undefined);
    }
    for (const vf of snapViewFields) {
      const exVf = await this.db.meta('view_fields').where({ id: vf.id }).first();
      if (!exVf) await this.db.meta('view_fields').insert(vf).catch(() => undefined);
    }

    // Restore M2M junction tables
    const junctionData: Record<string, any[]> = bundle.junctionData || {};
    for (const [jName, jRows] of Object.entries(junctionData)) {
      const hasJ = await this.db.knex.schema.withSchema(schema).hasTable(jName);
      if (!hasJ) continue;
      await this.db.knex.raw(`TRUNCATE TABLE "${schema}"."${jName}" CASCADE`);
      if (jRows.length > 0) {
        await this.db.knex.withSchema(schema).table(jName).insert(jRows);
      }
    }

    // Clear soft-deleted trash items since base state was restored
    await this.db.meta('trash_items').where({ base_id: baseId }).del();

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'snapshot',
      action: 'snapshot.restore',
      resourceType: 'snapshot',
      resourceId: snapshotId,
      metadata: { title: snap.title, tablesRestored, recordsRestored },
    });

    return {
      restored: true,
      snapshotId,
      title: snap.title,
      tablesRestored,
      recordsRestored,
    };
  }

  async cloneFromSnapshot(
    baseId: string,
    snapshotId: string,
    user: AuthenticatedUser,
    customTitle?: string,
  ) {
    const ctx = await this.security.resolveBaseAccess(baseId, user);
    const snap = await this.db
      .meta('snapshots')
      .where({ id: snapshotId, base_id: baseId })
      .first();
    if (!snap) throw new NotFoundException('Snapshot not found');

    const bundle = snap.schema_json;
    if (!bundle || !Array.isArray(bundle.tables)) {
      throw new BadRequestException('Invalid snapshot payload');
    }

    const newBaseId = generateShortId('prj');
    const newTitle =
      customTitle?.trim() ||
      `${ctx.base.title} (${new Date(snap.created_at).toLocaleDateString()})`;

    const newSlug = `snap-${newBaseId.slice(4)}`;
    await this.db.meta('bases').insert({
      id: newBaseId,
      workspace_id: ctx.base.workspace_id,
      title: newTitle,
      slug: newSlug,
      color: ctx.base.color || '#166EE1',
      icon: ctx.base.icon || 'database',
      is_private: Boolean(ctx.base.is_private),
      created_by: user.id,
    });

    await this.ddl.ensureProjectSchema(newBaseId);
    const newSchema = this.ddl.projectSchemaName(newBaseId);

    const snapTables: any[] = bundle.tables || [];
    const snapFields: any[] = bundle.fields || [];
    const snapViews: any[] = bundle.views || [];
    const snapData: Record<string, any[]> = bundle.data || {};

    let tablesCloned = 0;
    let recordsCloned = 0;

    for (const tbl of snapTables) {
      if (tbl.external_schema) continue;
      const newTid = generateShortId('tbl');

      await this.db.meta('tables').insert({
        ...tbl,
        id: newTid,
        base_id: newBaseId,
      });

      await this.db.meta('sidebar_sections').insert({
        id: generateShortId('sec'),
        base_id: newBaseId,
        parent_folder_id: null,
        entity_type: 'table',
        entity_id: newTid,
        title: tbl.title,
        order_index: tbl.order_index || 1,
      });

      await this.ddl.createPhysicalTable(newBaseId, tbl.table_name);

      const tFields = snapFields.filter((f) => f.table_id === tbl.id);
      for (const f of tFields) {
        const newFid = generateShortId('fld');
        await this.db.meta('fields').insert({
          ...f,
          id: newFid,
          table_id: newTid,
        });
        if (!this.ddl.isVirtualUidt(f.uidt) && !f.is_system) {
          const hasCol = await this.db.knex.schema
            .withSchema(newSchema)
            .hasColumn(tbl.table_name, f.column_name);
          if (!hasCol) {
            await this.ddl.addPhysicalColumn(newBaseId, tbl.table_name, f.column_name, f.uidt, {
              isUnique: Boolean(f.is_unique),
            });
          }
        }
      }

      const tViews = snapViews.filter((v) => v.table_id === tbl.id);
      for (const vw of tViews) {
        const newVid = generateShortId('vw');
        await this.db.meta('views').insert({
          ...vw,
          id: newVid,
          table_id: newTid,
          folder_id: null,
        });
      }

      const rows = snapData[tbl.table_name] || [];
      for (const r of rows) {
        const cleanRow: Record<string, any> = {};
        for (const [k, v] of Object.entries(r)) {
          cleanRow[k] =
            v !== null && typeof v === 'object' && !(v instanceof Date)
              ? JSON.stringify(v)
              : v;
        }
        await this.db.knex.withSchema(newSchema).table(tbl.table_name).insert(cleanRow);
        recordsCloned++;
      }
      if (rows.length > 0) {
        await this.db.knex.raw(
          `SELECT setval(pg_get_serial_sequence('"${newSchema}"."${tbl.table_name}"', 'id'), COALESCE((SELECT MAX(id) FROM "${newSchema}"."${tbl.table_name}"), 1), true)`,
        );
      }
      tablesCloned++;
    }

    return {
      cloned: true,
      base: {
        id: newBaseId,
        workspace_id: ctx.base.workspace_id,
        title: newTitle,
      },
      tablesCloned,
      recordsCloned,
    };
  }

  async deleteSnapshot(baseId: string, snapshotId: string, user: AuthenticatedUser) {
    await this.security.assertSchemaWrite(baseId, user);
    const deleted = await this.db
      .meta('snapshots')
      .where({ id: snapshotId, base_id: baseId })
      .del();
    if (!deleted) throw new NotFoundException('Snapshot not found');
    return { deleted: true, id: snapshotId };
  }

  // ==========================================================================
  // M4.3 — PROJECT TRASH (LIST, RESTORE & PERMANENT PURGE)
  // ==========================================================================

  async listTrash(baseId: string, user: AuthenticatedUser) {
    await this.security.resolveBaseAccess(baseId, user);
    const list = await this.db
      .meta('trash_items')
      .where({ base_id: baseId })
      .orderBy('deleted_at', 'desc');
    return { list, pageInfo: { totalRows: list.length } };
  }

  async restoreTrashItem(baseId: string, itemId: string, user: AuthenticatedUser) {
    const ctx = await this.security.resolveBaseAccess(baseId, user);
    const item = await this.db
      .meta('trash_items')
      .where({ id: itemId, base_id: baseId })
      .first();
    if (!item) throw new NotFoundException('Trash item not found');

    if (item.entity_type === 'record' && item.table_id) {
      await this.security.assertTableAction(baseId, item.table_id, user, 'edit');
      const table = await this.db.meta('tables').where({ id: item.table_id }).first();
      if (!table) throw new NotFoundException('Parent table no longer exists');
      const schema = this.ddl.projectSchemaName(baseId);
      const pkVal = /^\d+$/.test(item.entity_id) ? Number(item.entity_id) : item.entity_id;
      await this.db.knex
        .withSchema(schema)
        .table(table.table_name)
        .where({ id: pkVal })
        .update({ nc_deleted_at: null, updated_at: new Date(), updated_by: user.id });
    }

    await this.db.meta('trash_items').where({ id: itemId }).del();

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'trash',
      action: 'trash.restore',
      resourceType: item.entity_type,
      resourceId: item.entity_id,
      metadata: { trashItemId: itemId, title: item.title },
    });

    return { restored: true, id: itemId, entity_type: item.entity_type, entity_id: item.entity_id };
  }

  async purgeTrashItem(baseId: string, itemId: string, user: AuthenticatedUser) {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    const item = await this.db
      .meta('trash_items')
      .where({ id: itemId, base_id: baseId })
      .first();
    if (!item) throw new NotFoundException('Trash item not found');

    if (item.entity_type === 'record' && item.table_id) {
      const table = await this.db.meta('tables').where({ id: item.table_id }).first();
      if (table && !table.external_schema) {
        const schema = this.ddl.projectSchemaName(baseId);
        const pkVal = /^\d+$/.test(item.entity_id) ? Number(item.entity_id) : item.entity_id;
        await this.db.knex
          .withSchema(schema)
          .table(table.table_name)
          .where({ id: pkVal })
          .whereNotNull('nc_deleted_at')
          .del();
      }
    }

    await this.db.meta('trash_items').where({ id: itemId }).del();

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'trash',
      action: 'trash.purge',
      resourceType: item.entity_type,
      resourceId: item.entity_id,
      metadata: { title: item.title },
    });

    return { purged: true, id: itemId };
  }

  async emptyTrash(baseId: string, user: AuthenticatedUser) {
    await this.security.assertSchemaWrite(baseId, user);
    const items = await this.db.meta('trash_items').where({ base_id: baseId });
    for (const item of items) {
      await this.purgeTrashItem(baseId, item.id, user);
    }
    return { purgedCount: items.length };
  }

  // ==========================================================================
  // M4.3 — SUPER-ADMIN PANEL (LOCAL ENTERPRISE UNLOCKED)
  // ==========================================================================

  private assertSuperAdmin(user: AuthenticatedUser) {
    if (!user.is_super_admin) {
      throw new ForbiddenException('Super-Admin privileges required');
    }
  }

  async getAdminOverview(user: AuthenticatedUser): Promise<SuperAdminOverviewDto> {
    this.assertSuperAdmin(user);
    const [users, workspaces, bases, tables, extSources, auditLogs, snapshots] = await Promise.all([
      this.db.meta('users').count<{ count: string }>('* as count').first(),
      this.db.meta('workspaces').count<{ count: string }>('* as count').first(),
      this.db.meta('bases').whereNull('deleted_at').count<{ count: string }>('* as count').first(),
      this.db.meta('tables').count<{ count: string }>('* as count').first(),
      this.db.meta('data_sources').where({ is_internal: false }).count<{ count: string }>('* as count').first(),
      this.db.meta('audit_logs').count<{ count: string }>('* as count').first(),
      this.db.meta('snapshots').count<{ count: string }>('* as count').first(),
    ]);

    return {
      edition: 'local-enterprise-unlocked',
      limits: {
        seats: 'unlimited',
        records: 'unlimited',
        storage: 'unlimited',
        externalDataSources: 'unlimited',
        paywalls: false,
      },
      counts: {
        users: Number(users?.count || 0),
        workspaces: Number(workspaces?.count || 0),
        bases: Number(bases?.count || 0),
        tables: Number(tables?.count || 0),
        externalDataSources: Number(extSources?.count || 0),
        auditLogs: Number(auditLogs?.count || 0),
        snapshots: Number(snapshots?.count || 0),
      },
    };
  }

  async listAdminUsers(user: AuthenticatedUser) {
    this.assertSuperAdmin(user);
    return this.db
      .meta('users')
      .select('id', 'email', 'display_name', 'locale', 'theme', 'totp_enabled', 'is_super_admin', 'created_at')
      .orderBy('created_at', 'desc');
  }

  async updateAdminUser(
    targetUserId: string,
    user: AuthenticatedUser,
    dto: { is_super_admin?: boolean; display_name?: string },
  ) {
    this.assertSuperAdmin(user);
    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.is_super_admin !== undefined) patch.is_super_admin = Boolean(dto.is_super_admin);
    if (dto.display_name !== undefined) patch.display_name = dto.display_name.trim();

    const [updated] = await this.db
      .meta('users')
      .where({ id: targetUserId })
      .update(patch)
      .returning(['id', 'email', 'display_name', 'is_super_admin', 'updated_at']);
    if (!updated) throw new NotFoundException('User not found');

    await this.audit.log({
      actorId: user.id,
      actorEmail: user.email,
      category: 'admin',
      action: 'admin.user.update',
      resourceType: 'user',
      resourceId: targetUserId,
      metadata: patch,
    });
    return updated;
  }

  async listAdminWorkspaces(user: AuthenticatedUser) {
    this.assertSuperAdmin(user);
    return this.db.knex
      .select(
        'w.*',
        this.db.knex.raw(
          '(SELECT COUNT(*)::int FROM _nc_meta.workspace_members m WHERE m.workspace_id = w.id) as members_count',
        ),
        this.db.knex.raw(
          '(SELECT COUNT(*)::int FROM _nc_meta.bases b WHERE b.workspace_id = w.id AND b.deleted_at IS NULL) as bases_count',
        ),
      )
      .from('_nc_meta.workspaces as w')
      .orderBy('w.created_at', 'desc');
  }

  async listAdminAuditLogs(user: AuthenticatedUser, query: Record<string, any>) {
    this.assertSuperAdmin(user);
    return this.audit.query({
      category: query.category,
      action: query.action,
      search: query.search,
      limit: query.limit ? Number(query.limit) : 50,
      offset: query.offset ? Number(query.offset) : 0,
    });
  }
}
