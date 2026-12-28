import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { Knex } from 'knex';
import type {
  ApiTokenScopeAction,
  EffectiveResourcePermissions,
  PermissionResourceType,
  RlsAction,
  RlsConditionRule,
  RlsFilterTree,
  RlsPolicyDto,
  WorkspaceRole,
} from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';

const ROLE_RANK: Record<WorkspaceRole, number> = {
  owner: 5,
  creator: 4,
  editor: 3,
  commenter: 2,
  viewer: 1,
};

export interface BaseAccessContext {
  base: any;
  workspaceRole: WorkspaceRole;
  effectiveRole: WorkspaceRole;
  teamIds: string[];
  teamNames: string[];
  user: AuthenticatedUser;
}

export interface RlsUserContext {
  userId: string;
  email: string;
  displayName: string;
  teamIds: string[];
  teamNames: string[];
}

@Injectable()
export class SecurityService {
  constructor(private readonly db: DatabaseService) {}

  roleBaseline(role: WorkspaceRole): EffectiveResourcePermissions {
    switch (role) {
      case 'owner':
      case 'creator':
        return { can_view: true, can_create: true, can_edit: true, can_delete: true, can_export: true };
      case 'editor':
        return { can_view: true, can_create: true, can_edit: true, can_delete: true, can_export: true };
      case 'commenter':
      case 'viewer':
      default:
        return { can_view: true, can_create: false, can_edit: false, can_delete: false, can_export: false };
    }
  }

  /**
   * Resolves all teams a user belongs to in a workspace, including inherited ancestor teams
   * via parent_team_id hierarchy.
   */
  async getUserTeamsWithHierarchy(
    workspaceId: string,
    userId: string,
  ): Promise<{ teamIds: string[]; teamNames: string[] }> {
    const [allTeams, memberships] = await Promise.all([
      this.db
        .meta('teams')
        .where({ workspace_id: workspaceId })
        .catch(() => []),
      this.db
        .meta('team_members')
        .where({ user_id: userId })
        .catch(() => []),
    ]);

    if (!allTeams.length || !memberships.length) {
      return { teamIds: [], teamNames: [] };
    }

    const teamById = new Map<string, any>(allTeams.map((t: any) => [t.id, t]));
    const resolvedIds = new Set<string>();
    const resolvedNames = new Set<string>();

    for (const m of memberships) {
      let current = teamById.get(m.team_id);
      let depth = 0;
      while (current && depth < 16) {
        resolvedIds.add(current.id);
        if (current.name) resolvedNames.add(current.name);
        current = current.parent_team_id ? teamById.get(current.parent_team_id) : null;
        depth++;
      }
    }

    return {
      teamIds: Array.from(resolvedIds),
      teamNames: Array.from(resolvedNames),
    };
  }

  /**
   * Enforces fine-grained Scoped API Token boundaries (baseIds, tableIds, actions).
   */
  assertTokenScope(
    user: AuthenticatedUser | undefined,
    req: { baseId?: string; tableId?: string; action?: ApiTokenScopeAction },
  ): void {
    if (!user || user.authType !== 'api_token') return;

    if (user.tokenBaseId && req.baseId && user.tokenBaseId !== req.baseId) {
      throw new ForbiddenException('API token is scoped to a different project/base');
    }

    const scopes = user.tokenScopes;
    if (!scopes || scopes.all) return;

    if (req.baseId && Array.isArray(scopes.baseIds) && scopes.baseIds.length > 0) {
      if (!scopes.baseIds.includes(req.baseId)) {
        throw new ForbiddenException(`API token does not grant access to base ${req.baseId}`);
      }
    }

    if (req.tableId && Array.isArray(scopes.tableIds) && scopes.tableIds.length > 0) {
      if (!scopes.tableIds.includes(req.tableId)) {
        throw new ForbiddenException(`API token does not grant access to table ${req.tableId}`);
      }
    }

    if (req.action && Array.isArray(scopes.actions) && scopes.actions.length > 0) {
      if (!scopes.actions.includes(req.action)) {
        throw new ForbiddenException(`API token lacks required scope action: "${req.action}"`);
      }
    }
  }

  private async normalizeUser(userOrId: AuthenticatedUser | string): Promise<AuthenticatedUser> {
    if (typeof userOrId !== 'string') return userOrId;
    const row = await this.db.meta('users').where({ id: userOrId }).first();
    return {
      id: userOrId,
      email: row?.email || '',
      display_name: row?.display_name || '',
      is_super_admin: Boolean(row?.is_super_admin),
      authType: 'jwt',
    };
  }

  /**
   * Resolves user access to a base, enforcing Private Project allow-lists (user + team hierarchy)
   * and base-level role overrides.
   */
  async resolveBaseAccess(
    baseId: string,
    userOrId: AuthenticatedUser | string,
  ): Promise<BaseAccessContext> {
    const user = await this.normalizeUser(userOrId);
    this.assertTokenScope(user, { baseId });

    const base = await this.db
      .meta('bases')
      .where({ id: baseId })
      .whereNull('deleted_at')
      .first();
    if (!base) throw new NotFoundException('Project/Base not found');

    const wm = await this.db
      .meta('workspace_members')
      .where({ workspace_id: base.workspace_id, user_id: user.id })
      .first();

    if (!wm && !user.is_super_admin) {
      throw new ForbiddenException('You do not have access to this workspace');
    }

    const workspaceRole: WorkspaceRole = (wm?.role as WorkspaceRole) || 'owner';
    const { teamIds, teamNames } = await this.getUserTeamsWithHierarchy(base.workspace_id, user.id);

    const baseMembers = await this.db
      .meta('base_members')
      .where({ base_id: baseId })
      .catch(() => []);

    const directEntry = baseMembers.find((bm: any) => bm.user_id === user.id);
    const teamEntries = baseMembers.filter(
      (bm: any) => bm.team_id && teamIds.includes(bm.team_id),
    );

    // Private Project isolation: non-members cannot access unless owner/creator/super-admin/explicitly listed
    if (base.is_private) {
      const allowed =
        user.is_super_admin ||
        workspaceRole === 'owner' ||
        base.created_by === user.id ||
        Boolean(directEntry) ||
        teamEntries.length > 0;
      if (!allowed) {
        throw new ForbiddenException('This project is private. Explicit user or team membership is required.');
      }
    }

    let effectiveRole: WorkspaceRole = workspaceRole;
    if (directEntry?.role) {
      effectiveRole = directEntry.role as WorkspaceRole;
    } else if (teamEntries.length > 0) {
      // Pick highest-ranking team role
      effectiveRole = teamEntries.reduce((best: WorkspaceRole, entry: any) => {
        const r = entry.role as WorkspaceRole;
        return (ROLE_RANK[r] || 0) > (ROLE_RANK[best] || 0) ? r : best;
      }, teamEntries[0].role as WorkspaceRole);
    }

    return {
      base,
      workspaceRole,
      effectiveRole,
      teamIds,
      teamNames,
      user,
    };
  }

  /**
   * Filters a list of bases to hide Private Projects from users who are not authorized.
   */
  async filterAccessibleBases(bases: any[], userOrId: AuthenticatedUser | string): Promise<any[]> {
    if (bases.length === 0) return [];
    const user = await this.normalizeUser(userOrId);
    if (user.is_super_admin) return bases;

    const wsIds = Array.from(new Set(bases.map((b) => b.workspace_id)));
    const baseIds = bases.map((b) => b.id);

    const [wms, bms] = await Promise.all([
      this.db.meta('workspace_members').whereIn('workspace_id', wsIds).where({ user_id: user.id }),
      this.db.meta('base_members').whereIn('base_id', baseIds).catch(() => []),
    ]);

    const roleByWs = new Map<string, WorkspaceRole>(wms.map((m: any) => [m.workspace_id, m.role]));
    const teamsByWs = new Map<string, string[]>();
    for (const wid of wsIds) {
      const { teamIds } = await this.getUserTeamsWithHierarchy(wid, user.id);
      teamsByWs.set(wid, teamIds);
    }

    return bases.filter((b) => {
      if (!b.is_private) return true;
      if (roleByWs.get(b.workspace_id) === 'owner' || b.created_by === user.id) return true;
      const myTeams = teamsByWs.get(b.workspace_id) || [];
      return bms.some(
        (m: any) =>
          m.base_id === b.id &&
          (m.user_id === user.id || (m.team_id && myTeams.includes(m.team_id))),
      );
    });
  }

  /**
   * Resolves effective permissions for a resource (table/field/view/dashboard/document).
   * Precedence: explicit user rule > team rule > role rule > role baseline.
   */
  async resolveResourcePermissions(
    ctx: BaseAccessContext,
    resourceType: PermissionResourceType,
    resourceId: string,
  ): Promise<EffectiveResourcePermissions> {
    const baseline = this.roleBaseline(ctx.effectiveRole);
    const rules = await this.db
      .meta('permissions')
      .where({
        base_id: ctx.base.id,
        resource_type: resourceType,
        resource_id: resourceId,
      })
      .catch(() => []);

    if (rules.length === 0) return baseline;

    const userRule = rules.find(
      (r: any) => r.subject_type === 'user' && r.subject_id === ctx.user.id,
    );
    if (userRule) return this.pickPermFlags(userRule);

    // Owner/Super-Admin only overridden by explicit user rule, never locked out by team/role rule
    if (ctx.effectiveRole === 'owner' || ctx.user.is_super_admin) {
      return baseline;
    }

    const teamRules = rules.filter(
      (r: any) => r.subject_type === 'team' && ctx.teamIds.includes(r.subject_id),
    );
    if (teamRules.length > 0) {
      // Combine multiple team rules (union allow)
      return {
        can_view: teamRules.some((r: any) => Boolean(r.can_view)),
        can_create: teamRules.some((r: any) => Boolean(r.can_create)),
        can_edit: teamRules.some((r: any) => Boolean(r.can_edit)),
        can_delete: teamRules.some((r: any) => Boolean(r.can_delete)),
        can_export: teamRules.some((r: any) => Boolean(r.can_export)),
      };
    }

    const roleRule = rules.find(
      (r: any) => r.subject_type === 'role' && r.subject_id === ctx.effectiveRole,
    );
    if (roleRule) return this.pickPermFlags(roleRule);

    return baseline;
  }

  private pickPermFlags(rule: any): EffectiveResourcePermissions {
    return {
      can_view: Boolean(rule.can_view),
      can_create: Boolean(rule.can_create),
      can_edit: Boolean(rule.can_edit),
      can_delete: Boolean(rule.can_delete),
      can_export: Boolean(rule.can_export),
    };
  }

  async assertTableAction(
    baseId: string,
    tableId: string,
    userOrId: AuthenticatedUser | string,
    action: 'view' | 'create' | 'edit' | 'delete' | 'export',
  ): Promise<{ ctx: BaseAccessContext; perms: EffectiveResourcePermissions }> {
    const ctx = await this.resolveBaseAccess(baseId, userOrId);

    const tokenActionMap: Record<typeof action, ApiTokenScopeAction> = {
      view: 'read',
      create: 'create',
      edit: 'update',
      delete: 'delete',
      export: 'export',
    };
    this.assertTokenScope(ctx.user, { baseId, tableId, action: tokenActionMap[action] });

    const perms = await this.resolveResourcePermissions(ctx, 'table', tableId);
    const flagMap: Record<typeof action, boolean> = {
      view: perms.can_view,
      create: perms.can_create,
      edit: perms.can_edit,
      delete: perms.can_delete,
      export: perms.can_export,
    };

    if (!flagMap[action]) {
      throw new ForbiddenException(
        `Permission denied: role "${ctx.effectiveRole}" cannot ${action} records on this table`,
      );
    }

    return { ctx, perms };
  }

  async assertSchemaWrite(
    baseId: string,
    userOrId: AuthenticatedUser | string,
    tableId?: string,
  ): Promise<BaseAccessContext> {
    const ctx = await this.resolveBaseAccess(baseId, userOrId);
    this.assertTokenScope(ctx.user, { baseId, tableId, action: 'schema' });
    if (!ctx.user.is_super_admin && !['owner', 'creator'].includes(ctx.effectiveRole)) {
      throw new ForbiddenException(
        `Permission denied: role "${ctx.effectiveRole}" cannot modify schema`,
      );
    }
    return ctx;
  }

  async getFieldAcl(
    ctx: BaseAccessContext,
    fields: any[],
  ): Promise<{
    hiddenFieldIds: Set<string>;
    readOnlyFieldIds: Set<string>;
    visibleFields: any[];
  }> {
    const hiddenFieldIds = new Set<string>();
    const readOnlyFieldIds = new Set<string>();

    if (fields.length === 0) {
      return { hiddenFieldIds, readOnlyFieldIds, visibleFields: [] };
    }

    const fieldIds = fields.map((f) => f.id);
    const rules = await this.db
      .meta('permissions')
      .where({ base_id: ctx.base.id, resource_type: 'field' })
      .whereIn('resource_id', fieldIds)
      .catch(() => []);

    if (rules.length === 0) {
      return { hiddenFieldIds, readOnlyFieldIds, visibleFields: fields };
    }

    const baseline = this.roleBaseline(ctx.effectiveRole);
    for (const f of fields) {
      const fRules = rules.filter((r: any) => r.resource_id === f.id);
      if (fRules.length === 0) continue;

      let eff = baseline;
      const userRule = fRules.find(
        (r: any) => r.subject_type === 'user' && r.subject_id === ctx.user.id,
      );
      if (userRule) {
        eff = this.pickPermFlags(userRule);
      } else if (ctx.effectiveRole !== 'owner' && !ctx.user.is_super_admin) {
        const teamRules = fRules.filter(
          (r: any) => r.subject_type === 'team' && ctx.teamIds.includes(r.subject_id),
        );
        if (teamRules.length > 0) {
          eff = {
            can_view: teamRules.some((r: any) => Boolean(r.can_view)),
            can_create: teamRules.some((r: any) => Boolean(r.can_create)),
            can_edit: teamRules.some((r: any) => Boolean(r.can_edit)),
            can_delete: teamRules.some((r: any) => Boolean(r.can_delete)),
            can_export: teamRules.some((r: any) => Boolean(r.can_export)),
          };
        } else {
          const roleRule = fRules.find(
            (r: any) => r.subject_type === 'role' && r.subject_id === ctx.effectiveRole,
          );
          if (roleRule) eff = this.pickPermFlags(roleRule);
        }
      }

      if (!eff.can_view) {
        hiddenFieldIds.add(f.id);
        readOnlyFieldIds.add(f.id);
      } else if (!eff.can_edit) {
        readOnlyFieldIds.add(f.id);
      }
    }

    const visibleFields = fields.filter((f) => !hiddenFieldIds.has(f.id));
    return { hiddenFieldIds, readOnlyFieldIds, visibleFields };
  }

  // ==========================================================================
  // M4.2 — ROW-LEVEL SECURITY (RLS) KNEX QUERY INJECTOR
  // ==========================================================================

  async getActiveRlsPolicies(
    ctx: BaseAccessContext,
    tableId: string,
    action: RlsAction,
  ): Promise<RlsPolicyDto[]> {
    const all = await this.db
      .meta('rls_policies')
      .where({ table_id: tableId, action, is_enabled: true })
      .catch(() => []);

    if (all.length === 0) return [];

    // Explicit user-targeted RLS policies always apply
    const userPolicies = all.filter(
      (p: any) => p.subject_type === 'user' && p.subject_id === ctx.user.id,
    );
    if (userPolicies.length > 0) return userPolicies;

    // Workspace/base owners & super-admins bypass role/team RLS unless directly targeted
    if (ctx.effectiveRole === 'owner' || ctx.user.is_super_admin) {
      return [];
    }

    const teamPolicies = all.filter(
      (p: any) => p.subject_type === 'team' && ctx.teamIds.includes(p.subject_id),
    );
    const rolePolicies = all.filter(
      (p: any) => p.subject_type === 'role' && p.subject_id === ctx.effectiveRole,
    );

    return [...teamPolicies, ...rolePolicies];
  }

  private resolveDynamicTokenValues(rawValue: any, userCtx: RlsUserContext): {
    isToken: boolean;
    values: string[];
  } {
    if (rawValue === '$currentUser') {
      const vals = [userCtx.email, userCtx.userId, userCtx.displayName].filter(Boolean);
      return { isToken: true, values: Array.from(new Set(vals)) };
    }
    if (rawValue === '$currentUserTeams') {
      const vals = [...userCtx.teamIds, ...userCtx.teamNames].filter(Boolean);
      return { isToken: true, values: Array.from(new Set(vals)) };
    }
    return { isToken: false, values: Array.isArray(rawValue) ? rawValue.map(String) : [String(rawValue ?? '')] };
  }

  private resolveFieldColumn(fieldRef: string, fields: any[]): string | null {
    const f = fields.find(
      (x) => x.id === fieldRef || x.title === fieldRef || x.column_name === fieldRef,
    );
    if (!f) {
      if (['id', 'created_by', 'updated_by'].includes(fieldRef)) return fieldRef;
      return null;
    }
    return f.column_name;
  }

  /**
   * Injects active RLS policies directly into a Knex query builder as parameterized SQL WHERE clauses.
   * Multiple policies for the same user/action are OR-ed together (standard permissive RLS semantics);
   * if a policy matches `$currentUserTeams` and the user belongs to zero teams, injects `1 = 0`.
   */
  applyRlsToKnexQuery(
    qb: Knex.QueryBuilder,
    fields: any[],
    policies: RlsPolicyDto[],
    userCtx: RlsUserContext,
  ): void {
    if (!policies || policies.length === 0) return;

    qb.andWhere((outer) => {
      policies.forEach((policy, idx) => {
        const tree: RlsFilterTree = policy.filter_tree_json || { logicalOp: 'and', rules: [] };
        const method = idx === 0 ? 'where' : 'orWhere';
        outer[method]((branch) => {
          this.applyFilterTreeToKnex(branch, fields, tree, userCtx);
        });
      });
    });
  }

  private applyFilterTreeToKnex(
    qb: Knex.QueryBuilder,
    fields: any[],
    tree: RlsFilterTree,
    userCtx: RlsUserContext,
  ): void {
    const rules = tree.rules || [];
    const groups = tree.groups || [];
    if (rules.length === 0 && groups.length === 0) {
      qb.whereRaw('1 = 1');
      return;
    }

    const isOr = tree.logicalOp === 'or';
    let first = true;

    const attach = (fn: (b: Knex.QueryBuilder) => void) => {
      if (first) {
        qb.where(fn);
        first = false;
      } else if (isOr) {
        qb.orWhere(fn);
      } else {
        qb.andWhere(fn);
      }
    };

    for (const rule of rules) {
      attach((b) => this.applyRuleToKnex(b, fields, rule, userCtx));
    }

    for (const grp of groups) {
      attach((b) => this.applyFilterTreeToKnex(b, fields, grp, userCtx));
    }
  }

  private applyRuleToKnex(
    qb: Knex.QueryBuilder,
    fields: any[],
    rule: RlsConditionRule,
    userCtx: RlsUserContext,
  ): void {
    const col = this.resolveFieldColumn(rule.field, fields);
    if (!col) {
      qb.whereRaw('1 = 0');
      return;
    }

    const tokenInfo = this.resolveDynamicTokenValues(rule.value, userCtx);

    switch (rule.op) {
      case 'isBlank':
        qb.whereNull(col).orWhereRaw(`TRIM(COALESCE(??::text, '')) = ''`, [col]);
        return;
      case 'isNotBlank':
        qb.whereNotNull(col).andWhereRaw(`TRIM(COALESCE(??::text, '')) <> ''`, [col]);
        return;
      case 'eq':
        if (tokenInfo.isToken) {
          if (tokenInfo.values.length === 0) {
            qb.whereRaw('1 = 0');
            return;
          }
          qb.whereRaw(
            `LOWER(COALESCE(??::text, '')) IN (${tokenInfo.values.map(() => '?').join(',')})`,
            [col, ...tokenInfo.values.map((v) => v.toLowerCase())],
          );
          return;
        }
        qb.whereRaw(`LOWER(COALESCE(??::text, '')) = LOWER(?)`, [col, String(rule.value ?? '')]);
        return;
      case 'neq':
        if (tokenInfo.isToken) {
          if (tokenInfo.values.length === 0) {
            qb.whereRaw('1 = 1');
            return;
          }
          qb.whereRaw(
            `LOWER(COALESCE(??::text, '')) NOT IN (${tokenInfo.values.map(() => '?').join(',')})`,
            [col, ...tokenInfo.values.map((v) => v.toLowerCase())],
          );
          return;
        }
        qb.whereRaw(`LOWER(COALESCE(??::text, '')) <> LOWER(?)`, [col, String(rule.value ?? '')]);
        return;
      case 'in': {
        const vals = tokenInfo.values;
        if (vals.length === 0) {
          qb.whereRaw('1 = 0');
          return;
        }
        qb.whereRaw(
          `LOWER(COALESCE(??::text, '')) IN (${vals.map(() => '?').join(',')})`,
          [col, ...vals.map((v) => v.toLowerCase())],
        );
        return;
      }
      case 'notIn': {
        const vals = tokenInfo.values;
        if (vals.length === 0) {
          qb.whereRaw('1 = 1');
          return;
        }
        qb.whereRaw(
          `LOWER(COALESCE(??::text, '')) NOT IN (${vals.map(() => '?').join(',')})`,
          [col, ...vals.map((v) => v.toLowerCase())],
        );
        return;
      }
      case 'like':
        qb.whereRaw(`COALESCE(??::text, '') ILIKE ?`, [col, `%${String(rule.value ?? '')}%`]);
        return;
      case 'notLike':
        qb.whereRaw(`COALESCE(??::text, '') NOT ILIKE ?`, [col, `%${String(rule.value ?? '')}%`]);
        return;
      case 'gt':
        qb.where(col, '>', rule.value);
        return;
      case 'gte':
        qb.where(col, '>=', rule.value);
        return;
      case 'lt':
        qb.where(col, '<', rule.value);
        return;
      case 'lte':
        qb.where(col, '<=', rule.value);
        return;
      default:
        qb.whereRaw('1 = 1');
    }
  }

  /**
   * In-memory evaluator mirroring applyRlsToKnexQuery for write/delete validation & realtime checks.
   */
  matchesRlsPolicies(
    rawRow: Record<string, any>,
    fields: any[],
    policies: RlsPolicyDto[],
    userCtx: RlsUserContext,
  ): boolean {
    if (!policies || policies.length === 0) return true;
    return policies.some((p) =>
      this.matchesFilterTree(rawRow, fields, p.filter_tree_json || { logicalOp: 'and', rules: [] }, userCtx),
    );
  }

  private matchesFilterTree(
    rawRow: Record<string, any>,
    fields: any[],
    tree: RlsFilterTree,
    userCtx: RlsUserContext,
  ): boolean {
    const results: boolean[] = [];
    for (const r of tree.rules || []) {
      results.push(this.matchesRule(rawRow, fields, r, userCtx));
    }
    for (const g of tree.groups || []) {
      results.push(this.matchesFilterTree(rawRow, fields, g, userCtx));
    }
    if (results.length === 0) return true;
    return tree.logicalOp === 'or' ? results.some(Boolean) : results.every(Boolean);
  }

  private matchesRule(
    rawRow: Record<string, any>,
    fields: any[],
    rule: RlsConditionRule,
    userCtx: RlsUserContext,
  ): boolean {
    const col = this.resolveFieldColumn(rule.field, fields);
    if (!col) return false;
    const raw = rawRow[col];
    const str = raw === null || raw === undefined ? '' : String(raw);
    const lower = str.toLowerCase();
    const tokenInfo = this.resolveDynamicTokenValues(rule.value, userCtx);
    const lowerVals = tokenInfo.values.map((v) => v.toLowerCase());

    switch (rule.op) {
      case 'isBlank':
        return str.trim() === '';
      case 'isNotBlank':
        return str.trim() !== '';
      case 'eq':
        return tokenInfo.isToken ? lowerVals.includes(lower) : lower === String(rule.value ?? '').toLowerCase();
      case 'neq':
        return tokenInfo.isToken ? !lowerVals.includes(lower) : lower !== String(rule.value ?? '').toLowerCase();
      case 'in':
        return lowerVals.includes(lower);
      case 'notIn':
        return !lowerVals.includes(lower);
      case 'like':
        return lower.includes(String(rule.value ?? '').toLowerCase());
      case 'notLike':
        return !lower.includes(String(rule.value ?? '').toLowerCase());
      case 'gt':
        return Number(raw) > Number(rule.value);
      case 'gte':
        return Number(raw) >= Number(rule.value);
      case 'lt':
        return Number(raw) < Number(rule.value);
      case 'lte':
        return Number(raw) <= Number(rule.value);
      default:
        return true;
    }
  }
}
