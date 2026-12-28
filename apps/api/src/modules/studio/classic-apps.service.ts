import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CLASSIC_APP_COLORS,
  CLASSIC_APP_ICONS,
  CLASSIC_APP_LAYOUTS,
  CLASSIC_APP_STYLES,
  generateShortId,
  slugify,
  type ClassicAppBrokenRef,
  type ClassicAppCollaboratorDto,
  type ClassicAppDto,
  type ClassicAppPageDto,
  type ClassicAppPageLayout,
  type ClassicAppStyle,
} from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { RecordsService } from '../records/records.service';
import { SecurityService } from '../security/security.service';

@Injectable()
export class ClassicAppsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly security: SecurityService,
    private readonly recordsService: RecordsService,
  ) {}

  getWizardCatalog() {
    return {
      icons: CLASSIC_APP_ICONS,
      colors: CLASSIC_APP_COLORS,
      styles: CLASSIC_APP_STYLES,
      layouts: CLASSIC_APP_LAYOUTS,
    };
  }

  async listByBase(baseId: string, user: AuthenticatedUser): Promise<ClassicAppDto[]> {
    await this.security.resolveBaseAccess(baseId, user);
    const apps = await this.db
      .meta('classic_apps')
      .where({ base_id: baseId })
      .orderBy('updated_at', 'desc');
    return this.attachPagesAndCollabs(apps);
  }

  async listByWorkspace(workspaceId: string, user: AuthenticatedUser): Promise<ClassicAppDto[]> {
    // Includes base-accessible apps AND app-only collaborated apps for this user!
    const allApps = await this.db
      .meta('classic_apps')
      .where({ workspace_id: workspaceId })
      .orderBy('updated_at', 'desc');
    const out: ClassicAppDto[] = [];
    for (const app of allApps) {
      const access = await this.resolveAppAccess(app, user, false);
      if (access) out.push(app);
    }
    return this.attachPagesAndCollabs(out);
  }

  private async attachPagesAndCollabs(apps: any[]): Promise<ClassicAppDto[]> {
    if (apps.length === 0) return [];
    const appIds = apps.map((a) => a.id);
    const [pages, collabs] = await Promise.all([
      this.db
        .meta('classic_app_pages')
        .whereIn('app_id', appIds)
        .orderBy('order_index', 'asc'),
      this.db
        .meta('classic_app_collaborators as c')
        .leftJoin('users as u', 'c.user_id', 'u.id')
        .select('c.*', 'u.email', 'u.display_name')
        .whereIn('c.app_id', appIds),
    ]);
    return apps.map((a) => ({
      ...a,
      pages: pages.filter((p: any) => p.app_id === a.id),
      collaborators: collabs.filter((c: any) => c.app_id === a.id),
    }));
  }

  /**
   * Resolves whether a user can access a Classic App either as a base member OR as an App-only collaborator.
   */
  async resolveAppAccess(
    app: any,
    user: AuthenticatedUser,
    throwOnDeny = true,
  ): Promise<{
    isBaseMember: boolean;
    role: string;
    appOnly: boolean;
    allowedPageIds: string[] | null; // null means all pages allowed
  } | null> {
    if (user.is_super_admin) {
      return { isBaseMember: true, role: 'owner', appOnly: false, allowedPageIds: null };
    }

    // Check explicit Classic App collaborator entry first (supports App-only users + Page-level ACL!)
    const collab = await this.db
      .meta('classic_app_collaborators')
      .where({ app_id: app.id, user_id: user.id })
      .first();

    if (collab) {
      const allowed: string[] = Array.isArray(collab.allowed_page_ids_json)
        ? collab.allowed_page_ids_json
        : [];
      return {
        isBaseMember: !collab.app_only,
        role: collab.role,
        appOnly: Boolean(collab.app_only),
        allowedPageIds: allowed.length > 0 ? allowed : null,
      };
    }

    // Fallback to base membership
    try {
      const baseCtx = await this.security.resolveBaseAccess(app.base_id, user);
      return {
        isBaseMember: true,
        role: baseCtx.effectiveRole,
        appOnly: false,
        allowedPageIds: null,
      };
    } catch {
      if (throwOnDeny) {
        throw new ForbiddenException('You do not have access to this Classic App');
      }
      return null;
    }
  }

  async getById(appId: string, user: AuthenticatedUser): Promise<ClassicAppDto> {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');
    const access = (await this.resolveAppAccess(app, user, true))!;

    const [allPages, collabs] = await Promise.all([
      this.db
        .meta('classic_app_pages')
        .where({ app_id: appId })
        .orderBy('order_index', 'asc'),
      this.db
        .meta('classic_app_collaborators as c')
        .leftJoin('users as u', 'c.user_id', 'u.id')
        .select('c.*', 'u.email', 'u.display_name')
        .where({ app_id: appId }),
    ]);

    // Filter visible pages for app-only/restricted collaborators
    const visiblePages =
      access.allowedPageIds !== null
        ? allPages.filter((p: any) => access.allowedPageIds!.includes(p.id))
        : allPages;

    return {
      ...app,
      pages: visiblePages,
      collaborators: collabs,
    };
  }

  async create(
    baseId: string,
    user: AuthenticatedUser,
    dto: {
      title: string;
      icon?: string;
      color?: string;
      style?: ClassicAppStyle;
      initialPage?: {
        title?: string;
        layout?: ClassicAppPageLayout;
        source_table_id?: string | null;
        config_json?: Record<string, any>;
      };
    },
  ): Promise<ClassicAppDto> {
    await this.security.resolveBaseAccess(baseId, user);
    const base = await this.db.meta('bases').where({ id: baseId }).first();
    if (!base) throw new NotFoundException('Base not found');

    const id = generateShortId('itf');
    const title = dto.title?.trim() || 'Untitled App';
    const [app] = await this.db
      .meta('classic_apps')
      .insert({
        id,
        workspace_id: base.workspace_id,
        base_id: baseId,
        title,
        slug: `${slugify(title)}-${id.slice(-4)}`,
        icon: dto.icon || 'layout-grid',
        color: dto.color || '#3366FF',
        style: dto.style || 'bold',
        draft_state_json: { version: 1 },
        published_state_json: null,
        version: 1,
        created_by: user.id,
      })
      .returning('*');

    const pages: ClassicAppPageDto[] = [];
    if (dto.initialPage) {
      const [page] = await this.db
        .meta('classic_app_pages')
        .insert({
          id: generateShortId('pag'),
          app_id: app.id,
          parent_page_id: null,
          title: dto.initialPage.title?.trim() || 'Overview',
          layout: dto.initialPage.layout || 'grid',
          source_table_id: dto.initialPage.source_table_id || null,
          config_json: dto.initialPage.config_json || {
            userFilters: 'none',
            allowSort: true,
            allowSearch: true,
            allowFilter: true,
            allowAddForm: true,
            allowPrint: true,
            allowCsvExport: true,
            allowCsvImport: false,
            visualizations: [dto.initialPage.layout || 'grid'],
          },
          is_hidden: false,
          order_index: 0,
        })
        .returning('*');
      pages.push(page);
    }

    return { ...app, pages, collaborators: [] };
  }

  async update(
    appId: string,
    user: AuthenticatedUser,
    dto: {
      title?: string;
      icon?: string;
      color?: string;
      style?: ClassicAppStyle;
      draft_state_json?: Record<string, any>;
      unpublish?: boolean;
    },
  ): Promise<ClassicAppDto> {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');
    await this.security.resolveBaseAccess(app.base_id, user);

    await this.db
      .meta('classic_apps')
      .where({ id: appId })
      .update({
        title: dto.title !== undefined ? dto.title.trim() || app.title : app.title,
        icon: dto.icon ?? app.icon,
        color: dto.color ?? app.color,
        style: dto.style ?? app.style,
        draft_state_json: dto.draft_state_json ?? app.draft_state_json,
        ...(dto.unpublish ? { published_at: null } : {}),
        updated_at: new Date(),
      });

    return this.getById(appId, user);
  }

  async remove(appId: string, user: AuthenticatedUser) {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');
    await this.security.resolveBaseAccess(app.base_id, user);
    await this.db.meta('classic_apps').where({ id: appId }).delete();
    return { deleted: true, id: appId };
  }

  // ---- PAGES CRUD (ALL 11 LAYOUTS) ----
  async createPage(
    appId: string,
    user: AuthenticatedUser,
    dto: {
      title?: string;
      layout?: ClassicAppPageLayout;
      source_table_id?: string | null;
      parent_page_id?: string | null;
      config_json?: Record<string, any>;
    },
  ): Promise<ClassicAppPageDto> {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');
    await this.security.resolveBaseAccess(app.base_id, user);

    const cntRow = await this.db
      .meta('classic_app_pages')
      .where({ app_id: appId })
      .count('* as cnt')
      .first();
    const orderIdx = Number(cntRow?.cnt || 0);

    const layout = dto.layout || 'grid';
    const [page] = await this.db
      .meta('classic_app_pages')
      .insert({
        id: generateShortId('pag'),
        app_id: appId,
        parent_page_id: dto.parent_page_id || null,
        title: dto.title?.trim() || `Page ${orderIdx + 1}`,
        layout,
        source_table_id: dto.source_table_id || null,
        config_json: dto.config_json || {
          userFilters: 'none',
          allowSort: true,
          allowSearch: true,
          allowFilter: true,
          allowAddForm: true,
          allowPrint: true,
          allowCsvExport: true,
          allowCsvImport: false,
          visualizations: [layout],
        },
        is_hidden: false,
        order_index: orderIdx,
      })
      .returning('*');
    return page;
  }

  async updatePage(
    pageId: string,
    user: AuthenticatedUser,
    dto: {
      title?: string;
      layout?: ClassicAppPageLayout;
      source_table_id?: string | null;
      config_json?: Record<string, any>;
      is_hidden?: boolean;
      order_index?: number;
    },
  ): Promise<ClassicAppPageDto> {
    const page = await this.db.meta('classic_app_pages').where({ id: pageId }).first();
    if (!page) throw new NotFoundException('Classic App page not found');
    const app = await this.db.meta('classic_apps').where({ id: page.app_id }).first();
    await this.security.resolveBaseAccess(app.base_id, user);

    const [updated] = await this.db
      .meta('classic_app_pages')
      .where({ id: pageId })
      .update({
        title: dto.title !== undefined ? dto.title : page.title,
        layout: dto.layout ?? page.layout,
        source_table_id: dto.source_table_id !== undefined ? dto.source_table_id : page.source_table_id,
        config_json: dto.config_json ?? page.config_json,
        is_hidden: dto.is_hidden !== undefined ? Boolean(dto.is_hidden) : page.is_hidden,
        order_index: dto.order_index !== undefined ? Number(dto.order_index) : page.order_index,
        updated_at: new Date(),
      })
      .returning('*');
    return updated;
  }

  async duplicatePage(pageId: string, user: AuthenticatedUser): Promise<ClassicAppPageDto> {
    const page = await this.db.meta('classic_app_pages').where({ id: pageId }).first();
    if (!page) throw new NotFoundException('Classic App page not found');
    return this.createPage(page.app_id, user, {
      title: `${page.title} (Copy)`,
      layout: page.layout,
      source_table_id: page.source_table_id,
      parent_page_id: page.parent_page_id,
      config_json: page.config_json,
    });
  }

  async deletePage(pageId: string, user: AuthenticatedUser) {
    const page = await this.db.meta('classic_app_pages').where({ id: pageId }).first();
    if (!page) throw new NotFoundException('Classic App page not found');
    const app = await this.db.meta('classic_apps').where({ id: page.app_id }).first();
    await this.security.resolveBaseAccess(app.base_id, user);
    await this.db.meta('classic_app_pages').where({ id: pageId }).delete();
    return { deleted: true, id: pageId };
  }

  // ---- BROKEN REFERENCE CHECKER (interfaceBrokenRefs) ----
  async checkBrokenRefs(appId: string, user: AuthenticatedUser): Promise<{
    hasBrokenRefs: boolean;
    brokenRefs: ClassicAppBrokenRef[];
  }> {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');
    await this.security.resolveBaseAccess(app.base_id, user);

    const pages = await this.db
      .meta('classic_app_pages')
      .where({ app_id: appId })
      .orderBy('order_index', 'asc');

    const [tables, fields, views] = await Promise.all([
      this.db.meta('tables').select('id').where({ base_id: app.base_id }),
      this.db
        .meta('fields as f')
        .join('tables as t', 'f.table_id', 't.id')
        .select('f.id', 'f.table_id')
        .where('t.base_id', app.base_id),
      this.db
        .meta('views as v')
        .join('tables as t', 'v.table_id', 't.id')
        .select('v.id', 'v.table_id')
        .where('t.base_id', app.base_id),
    ]);

    const tableIds = new Set(tables.map((t: any) => t.id));
    const fieldIds = new Set(fields.map((f: any) => f.id));
    const viewIds = new Set(views.map((v: any) => v.id));

    const brokenRefs: ClassicAppBrokenRef[] = [];

    for (const p of pages) {
      if (p.source_table_id && !tableIds.has(p.source_table_id)) {
        brokenRefs.push({
          pageId: p.id,
          pageTitle: p.title,
          refType: 'table',
          refId: p.source_table_id,
          message: `Source table ${p.source_table_id} no longer exists`,
        });
      }

      const cfg = p.config_json || {};
      if (cfg.viewId && !viewIds.has(cfg.viewId)) {
        brokenRefs.push({
          pageId: p.id,
          pageTitle: p.title,
          refType: 'view',
          refId: cfg.viewId,
          message: `Referenced view ${cfg.viewId} no longer exists`,
        });
      }

      const referencedFields: string[] = [];
      if (Array.isArray(cfg.fieldIds)) referencedFields.push(...cfg.fieldIds);
      if (cfg.stackFieldId) referencedFields.push(cfg.stackFieldId);
      if (cfg.dateFieldId) referencedFields.push(cfg.dateFieldId);
      if (cfg.titleFieldId) referencedFields.push(cfg.titleFieldId);

      for (const fid of new Set(referencedFields)) {
        if (fid && !fieldIds.has(fid)) {
          brokenRefs.push({
            pageId: p.id,
            pageTitle: p.title,
            refType: 'field',
            refId: fid,
            message: `Referenced field ${fid} was deleted or removed`,
          });
        }
      }
    }

    return {
      hasBrokenRefs: brokenRefs.length > 0,
      brokenRefs,
    };
  }

  // ---- DRAFT -> PUBLISH WORKFLOW ----
  async publish(appId: string, user: AuthenticatedUser, force = false) {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');
    await this.security.resolveBaseAccess(app.base_id, user);

    const refCheck = await this.checkBrokenRefs(appId, user);
    if (refCheck.hasBrokenRefs && !force) {
      throw new BadRequestException({
        message: 'Cannot publish Classic App with broken references',
        brokenRefs: refCheck.brokenRefs,
      });
    }

    const pages = await this.db
      .meta('classic_app_pages')
      .where({ app_id: appId })
      .orderBy('order_index', 'asc');

    const nextVersion = Number(app.version || 1) + 1;
    const publishedState = {
      title: app.title,
      icon: app.icon,
      color: app.color,
      style: app.style,
      pages,
      publishedBy: user.id,
      publishedAt: new Date().toISOString(),
    };

    const [updated] = await this.db
      .meta('classic_apps')
      .where({ id: appId })
      .update({
        published_state_json: publishedState,
        published_at: new Date(),
        version: nextVersion,
        updated_at: new Date(),
      })
      .returning('*');

    return { ...updated, pages, brokenRefs: refCheck.brokenRefs };
  }

  // ---- APP-ONLY COLLABORATORS & PAGE-LEVEL ACL ----
  async listCollaborators(appId: string, user: AuthenticatedUser): Promise<ClassicAppCollaboratorDto[]> {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');
    await this.security.resolveBaseAccess(app.base_id, user);
    return this.db
      .meta('classic_app_collaborators as c')
      .leftJoin('users as u', 'c.user_id', 'u.id')
      .select('c.*', 'u.email', 'u.display_name')
      .where({ app_id: appId });
  }

  async upsertCollaborator(
    appId: string,
    user: AuthenticatedUser,
    dto: {
      email?: string;
      user_id?: string;
      role?: 'owner' | 'creator' | 'editor' | 'commenter' | 'viewer';
      app_only?: boolean;
      allowed_page_ids_json?: string[];
    },
  ): Promise<ClassicAppCollaboratorDto> {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');
    await this.security.resolveBaseAccess(app.base_id, user);

    let targetUserId = dto.user_id;
    let targetUser: any = null;
    if (!targetUserId && dto.email) {
      targetUser = await this.db
        .meta('users')
        .whereRaw('LOWER(email) = ?', [dto.email.trim().toLowerCase()])
        .first();
      if (!targetUser) throw new NotFoundException(`User ${dto.email} not found`);
      targetUserId = targetUser.id;
    } else if (targetUserId) {
      targetUser = await this.db.meta('users').where({ id: targetUserId }).first();
    }
    if (!targetUserId) throw new BadRequestException('email or user_id is required');

    const existing = await this.db
      .meta('classic_app_collaborators')
      .where({ app_id: appId, user_id: targetUserId })
      .first();

    const allowedPages = Array.isArray(dto.allowed_page_ids_json) ? dto.allowed_page_ids_json : [];

    if (existing) {
      const [u] = await this.db
        .meta('classic_app_collaborators')
        .where({ id: existing.id })
        .update({
          role: dto.role ?? existing.role,
          app_only: dto.app_only !== undefined ? Boolean(dto.app_only) : existing.app_only,
          allowed_page_ids_json: JSON.stringify(allowedPages),
        })
        .returning('*');
      return { ...u, email: targetUser?.email, display_name: targetUser?.display_name };
    }

    const [created] = await this.db
      .meta('classic_app_collaborators')
      .insert({
        id: generateShortId('itfc'),
        app_id: appId,
        user_id: targetUserId,
        role: dto.role || 'viewer',
        app_only: dto.app_only !== false,
        allowed_page_ids_json: JSON.stringify(allowedPages),
      })
      .returning('*');
    return { ...created, email: targetUser?.email, display_name: targetUser?.display_name };
  }

  async removeCollaborator(appId: string, collabId: string, user: AuthenticatedUser) {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');
    await this.security.resolveBaseAccess(app.base_id, user);
    await this.db.meta('classic_app_collaborators').where({ id: collabId, app_id: appId }).delete();
    return { deleted: true, id: collabId };
  }

  // ---- LIVE PAGE DATA WITH STRICT PAGE-LEVEL ACL ENFORCEMENT ----
  async getPageLiveData(appId: string, pageId: string, user: AuthenticatedUser) {
    const app = await this.db.meta('classic_apps').where({ id: appId }).first();
    if (!app) throw new NotFoundException('Classic App not found');

    const access = (await this.resolveAppAccess(app, user, true))!;
    const page = await this.db.meta('classic_app_pages').where({ id: pageId, app_id: appId }).first();
    if (!page) throw new NotFoundException('Page not found');

    // Enforce Page-level ACL!
    if (access.allowedPageIds !== null && !access.allowedPageIds.includes(page.id)) {
      throw new ForbiddenException(`Access denied to Classic App page "${page.title}"`);
    }

    // Check granular app_page permission rules for base members too
    if (access.isBaseMember && !access.appOnly) {
      try {
        const baseCtx = await this.security.resolveBaseAccess(app.base_id, user);
        const pagePerms = await this.security.resolveResourcePermissions(baseCtx, 'app_page', page.id);
        if (!pagePerms.can_view) {
          throw new ForbiddenException(`Page-level ACL denied viewing "${page.title}"`);
        }
      } catch (err) {
        if (err instanceof ForbiddenException) throw err;
      }
    }

    if (!page.source_table_id) {
      return { page, access, fields: [], records: [], total: 0 };
    }

    // For App-only collaborators who are NOT base members, query records via app owner service context
    // after verifying Page-level ACL above!
    const queryActor: AuthenticatedUser = access.appOnly
      ? {
          id: app.created_by || user.id,
          email: user.email,
          display_name: user.display_name,
          is_super_admin: true,
          authType: 'jwt',
        }
      : user;

    const [fields, data] = await Promise.all([
      this.db
        .meta('fields')
        .where({ table_id: page.source_table_id })
        .orderBy('order_index', 'asc'),
      this.recordsService.list(app.base_id, page.source_table_id, queryActor, {
        offset: 0,
        limit: 200,
      }),
    ]);

    return {
      page,
      access,
      fields,
      records: data.records || [],
      total: data.pageInfo?.totalRows ?? (data.records || []).length,
    };
  }
}
