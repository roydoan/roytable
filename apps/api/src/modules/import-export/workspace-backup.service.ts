import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateShortId, slugify, UITypes } from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { BasesService } from '../bases/bases.service';
import { DdlService } from '../datasources/ddl.service';
import { FieldsService } from '../fields/fields.service';
import { RecordsService } from '../records/records.service';
import { RelationsService } from '../relations/relations.service';
import { AuditService } from '../security/audit.service';
import { TablesService } from '../tables/tables.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

export interface RoyTableWorkspaceBackupV1 {
  format: 'roytable-workspace-backup';
  version: 1;
  exportedAt: string;
  excluded: string[];
  workspace: {
    id: string;
    title: string;
    slug: string;
    settings_json?: Record<string, any>;
  };
  bases: Array<{
    id: string;
    title: string;
    slug: string;
    icon?: string;
    color?: string;
    is_private?: boolean;
    tables: Array<{
      id: string;
      title: string;
      table_name: string;
      description?: string | null;
      order_index?: number;
      fields: Array<{
        id: string;
        title: string;
        column_name: string;
        uidt: string;
        dt?: string;
        is_display_value?: boolean;
        is_unique?: boolean;
        is_computed?: boolean;
        default_value_json?: any;
        options_json?: Record<string, any>;
        order_index?: number;
      }>;
      views: Array<{
        id: string;
        title: string;
        slug?: string;
        type: string;
        row_height?: string;
        expanded_record_mode?: string;
        meta_json?: Record<string, any>;
        order_index?: number;
      }>;
      records: Array<Record<string, any>>;
    }>;
    relations: Array<{
      source_table_id: string;
      target_table_id: string;
      relation_type: string;
      source_field_title?: string;
      target_field_title?: string;
    }>;
    docs: Array<{
      title: string;
      icon?: string | null;
      content_json?: any;
      content_markdown?: string | null;
    }>;
    dashboards: Array<{
      title: string;
      description?: string | null;
      layout_json?: any;
      widgets: Array<{
        title: string;
        type: string;
        config_json?: Record<string, any>;
        layout_json?: Record<string, any>;
      }>;
    }>;
    workflows: Array<{
      title: string;
      description?: string | null;
      trigger_type: string;
      trigger_config_json?: Record<string, any>;
      nodes_json?: any[];
      edges_json?: any[];
    }>;
  }>;
}

const SYSTEM_UIDTS = new Set<string>([
  UITypes.ID,
  UITypes.CreatedTime,
  UITypes.LastModifiedTime,
  UITypes.CreatedBy,
  UITypes.LastModifiedBy,
]);

const COMPUTED_OR_LINK_UIDTS = new Set<string>([
  UITypes.LinkToAnotherRecord,
  UITypes.Lookup,
  UITypes.Rollup,
  UITypes.Formula,
  'AiPrompt',
  'AIPrompt',
  UITypes.Button,
]);

@Injectable()
export class WorkspaceBackupService {
  constructor(
    private readonly db: DatabaseService,
    private readonly workspacesService: WorkspacesService,
    private readonly basesService: BasesService,
    private readonly tablesService: TablesService,
    private readonly fieldsService: FieldsService,
    private readonly recordsService: RecordsService,
    private readonly relationsService: RelationsService,
    private readonly ddl: DdlService,
    private readonly audit: AuditService,
  ) {}

  private async assertWorkspaceBackupAccess(workspaceId: string, user: AuthenticatedUser) {
    const workspace = await this.db.meta('workspaces').where({ id: workspaceId }).first();
    if (!workspace) {
      throw new NotFoundException('Workspace not found');
    }

    if (user.authType === 'local' || user.is_super_admin) {
      return workspace;
    }

    const membership = await this.workspacesService.assertMembership(workspaceId, user.id);
    if (!['owner', 'creator', 'admin'].includes(String(membership.role || '').toLowerCase())) {
      throw new ForbiddenException('Only workspace owners or creators can export/import backups');
    }
    return workspace;
  }

  private formatTimestamp(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
  }

  async exportWorkspaceBackup(
    workspaceId: string,
    user: AuthenticatedUser,
  ): Promise<{ filename: string; payload: RoyTableWorkspaceBackupV1 }> {
    const workspace = await this.assertWorkspaceBackupAccess(workspaceId, user);

    const bases = await this.db
      .meta('bases')
      .where({ workspace_id: workspaceId })
      .whereNull('deleted_at')
      .orderBy('created_at', 'asc');

    const exportedBases: RoyTableWorkspaceBackupV1['bases'] = [];

    for (const base of bases) {
      const schemaName = this.ddl.projectSchemaName(base.id);
      const tables = await this.db
        .meta('tables')
        .where({ base_id: base.id, is_m2m_junction: false })
        .orderBy('order_index', 'asc')
        .orderBy('created_at', 'asc');

      const exportedTables: RoyTableWorkspaceBackupV1['bases'][number]['tables'] = [];
      const tableFieldTitleMap = new Map<string, string>();

      for (const tbl of tables) {
        const fields = await this.db
          .meta('fields')
          .where({ table_id: tbl.id })
          .orderBy('order_index', 'asc')
          .orderBy('created_at', 'asc');

        for (const f of fields) {
          tableFieldTitleMap.set(f.id, f.title);
        }

        const views = await this.db
          .meta('views')
          .where({ table_id: tbl.id })
          .orderBy('order_index', 'asc')
          .orderBy('created_at', 'asc');

        let rawRows: Array<Record<string, any>> = [];
        try {
          rawRows = await this.db.knex
            .withSchema(schemaName)
            .from(tbl.table_name)
            .orderBy('nc_order', 'asc')
            .orderBy('id', 'asc');
        } catch {
          rawRows = [];
        }

        const scalarFields = fields.filter(
          (f: any) =>
            !f.is_system &&
            !SYSTEM_UIDTS.has(f.uidt) &&
            !COMPUTED_OR_LINK_UIDTS.has(f.uidt) &&
            f.dt !== 'virtual',
        );

        const records = rawRows.map((row) => {
          const item: Record<string, any> = {
            _orig_id: row.id,
            _nc_order: row.nc_order,
          };
          for (const f of scalarFields) {
            if (Object.prototype.hasOwnProperty.call(row, f.column_name)) {
              item[f.title] = row[f.column_name];
            }
          }
          return item;
        });

        exportedTables.push({
          id: tbl.id,
          title: tbl.title,
          table_name: tbl.table_name,
          description: tbl.description ?? null,
          order_index: tbl.order_index,
          fields: fields
            .filter((f: any) => !f.is_system && !SYSTEM_UIDTS.has(f.uidt))
            .map((f: any) => ({
              id: f.id,
              title: f.title,
              column_name: f.column_name,
              uidt: f.uidt,
              dt: f.dt,
              is_display_value: Boolean(f.is_display_value),
              is_unique: Boolean(f.is_unique),
              is_computed: Boolean(f.is_computed),
              default_value_json: f.default_value_json ?? null,
              options_json: f.options_json ?? {},
              order_index: f.order_index,
            })),
          views: views.map((v: any) => ({
            id: v.id,
            title: v.title,
            slug: v.slug,
            type: v.type,
            row_height: v.row_height,
            expanded_record_mode: v.expanded_record_mode,
            meta_json: v.meta_json ?? {},
            order_index: v.order_index,
          })),
          records,
        });
      }

      const relationsRaw = await this.db
        .meta('relations')
        .where({ base_id: base.id })
        .catch(() => []);
      const relations = relationsRaw.map((r: any) => ({
        source_table_id: r.source_table_id,
        target_table_id: r.target_table_id,
        relation_type: r.relation_type,
        source_field_title: tableFieldTitleMap.get(r.source_field_id) || undefined,
        target_field_title: tableFieldTitleMap.get(r.target_field_id) || undefined,
      }));

      const docsRaw = await this.db
        .meta('docs')
        .where({ base_id: base.id })
        .orderBy('created_at', 'asc')
        .catch(() => []);
      const docs = docsRaw.map((d: any) => ({
        title: d.title,
        icon: d.icon ?? null,
        content_json: d.content_json ?? null,
        content_markdown: d.content_markdown ?? null,
      }));

      const dashboardsRaw = await this.db
        .meta('dashboards')
        .where({ base_id: base.id })
        .orderBy('created_at', 'asc')
        .catch(() => []);
      const dashboards: RoyTableWorkspaceBackupV1['bases'][number]['dashboards'] = [];
      for (const dash of dashboardsRaw) {
        const widgetsRaw = await this.db
          .meta('dashboard_widgets')
          .where({ dashboard_id: dash.id })
          .orderBy('created_at', 'asc')
          .catch(() => []);
        dashboards.push({
          title: dash.title,
          description: dash.description ?? null,
          layout_json: dash.layout_json ?? null,
          widgets: widgetsRaw.map((w: any) => ({
            title: w.title,
            type: w.type,
            config_json: w.config_json ?? {},
            layout_json: w.layout_json ?? {},
          })),
        });
      }

      const workflowsRaw = await this.db
        .meta('workflows')
        .where({ base_id: base.id })
        .orderBy('created_at', 'asc')
        .catch(() => []);
      const workflows = workflowsRaw.map((wf: any) => ({
        title: wf.title,
        description: wf.description ?? null,
        trigger_type: wf.trigger_type,
        trigger_config_json: wf.trigger_config_json ?? {},
        nodes_json: wf.nodes_json ?? [],
        edges_json: wf.edges_json ?? [],
      }));

      exportedBases.push({
        id: base.id,
        title: base.title,
        slug: base.slug,
        icon: base.icon,
        color: base.color,
        is_private: Boolean(base.is_private),
        tables: exportedTables,
        relations,
        docs,
        dashboards,
        workflows,
      });
    }

    const now = new Date();
    const safeSlug = slugify(workspace.slug || workspace.title || 'workspace') || 'workspace';
    const filename = `roytable-backup-${safeSlug}-${this.formatTimestamp(now)}.json`;

    await this.audit.log({
      workspaceId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'snapshot',
      action: 'workspace.export_backup',
      resourceType: 'workspace',
      resourceId: workspaceId,
      metadata: { basesCount: exportedBases.length },
    });

    return {
      filename,
      payload: {
        format: 'roytable-workspace-backup',
        version: 1,
        exportedAt: now.toISOString(),
        excluded: ['encrypted_ai_api_keys', 'api_token_hashes', 'user_passwords'],
        workspace: {
          id: workspace.id,
          title: workspace.title,
          slug: workspace.slug,
          settings_json: workspace.settings_json ?? {},
        },
        bases: exportedBases,
      },
    };
  }

  async importWorkspaceBackup(
    workspaceId: string,
    user: AuthenticatedUser,
    rawInput: Buffer | string | Record<string, any>,
  ) {
    await this.assertWorkspaceBackupAccess(workspaceId, user);

    let parsed: RoyTableWorkspaceBackupV1;
    try {
      if (Buffer.isBuffer(rawInput)) {
        parsed = JSON.parse(rawInput.toString('utf8'));
      } else if (typeof rawInput === 'string') {
        parsed = JSON.parse(rawInput);
      } else {
        parsed = rawInput as RoyTableWorkspaceBackupV1;
      }
    } catch {
      throw new BadRequestException('Invalid backup JSON file');
    }

    if (
      !parsed ||
      parsed.format !== 'roytable-workspace-backup' ||
      parsed.version !== 1 ||
      !Array.isArray(parsed.bases)
    ) {
      throw new BadRequestException(
        'Unsupported backup schema. Expected format "roytable-workspace-backup" version 1.',
      );
    }

    const existingBases = await this.db
      .meta('bases')
      .where({ workspace_id: workspaceId })
      .whereNull('deleted_at');
    const existingBaseTitles = new Set(
      existingBases.map((b: any) => String(b.title || '').trim().toLowerCase()),
    );

    let basesImported = 0;
    let tablesImported = 0;
    let viewsImported = 0;
    let recordsImported = 0;
    let docsImported = 0;
    let dashboardsImported = 0;
    let workflowsImported = 0;
    const importedBaseIds: string[] = [];

    for (const srcBase of parsed.bases) {
      const baseTitleRaw = String(srcBase.title || 'Imported Base').trim();
      let finalTitle = baseTitleRaw;
      if (existingBaseTitles.has(finalTitle.toLowerCase())) {
        finalTitle = `${baseTitleRaw} (Imported)`;
      }
      existingBaseTitles.add(finalTitle.toLowerCase());

      const createdBase = await this.basesService.create(workspaceId, user.id, {
        title: finalTitle,
        icon: srcBase.icon || 'database',
        color: srcBase.color || '#3366FF',
        is_private: Boolean(srcBase.is_private),
      });
      basesImported++;
      importedBaseIds.push(createdBase.id);

      // Remove placeholder sidebar item created by BasesService.create
      await this.db
        .meta('sidebar_sections')
        .where({ base_id: createdBase.id, title: 'Table 1' })
        .del()
        .catch(() => {});

      const oldToNewTableId = new Map<string, string>();
      const tableMetaMap = new Map<string, any>();

      // Pass 1: Create tables & scalar fields
      for (const srcTable of srcBase.tables || []) {
        const createdTable = await this.tablesService.create(createdBase.id, user, {
          title: srcTable.title || 'Table',
          description: srcTable.description ?? undefined,
        });
        tablesImported++;
        oldToNewTableId.set(srcTable.id, createdTable.id);
        tableMetaMap.set(srcTable.id, createdTable);

        const defaultFields = await this.db
          .meta('fields')
          .where({ table_id: createdTable.id })
          .orderBy('order_index', 'asc');
        const defaultTitleField = defaultFields.find(
          (f: any) => f.column_name === 'title' || f.is_display_value,
        );

        const scalarSrcFields = (srcTable.fields || []).filter(
          (f) => !SYSTEM_UIDTS.has(f.uidt) && !COMPUTED_OR_LINK_UIDTS.has(f.uidt) && f.dt !== 'virtual',
        );

        let primaryHandled = false;
        for (const sf of scalarSrcFields) {
          if (
            !primaryHandled &&
            defaultTitleField &&
            (sf.is_display_value || sf.column_name === 'title') &&
            sf.uidt === UITypes.SingleLineText
          ) {
            if (sf.title && sf.title !== defaultTitleField.title) {
              await this.db
                .meta('fields')
                .where({ id: defaultTitleField.id })
                .update({ title: sf.title, updated_at: new Date() });
            }
            primaryHandled = true;
            continue;
          }

          try {
            await this.fieldsService.create(createdTable.id, user.id, {
              title: sf.title,
              uidt: sf.uidt as UITypes,
              is_unique: Boolean(sf.is_unique),
              default_value_json: sf.default_value_json ?? undefined,
              options_json: sf.options_json ?? {},
            });
          } catch {
            // Skip duplicate or unsupported column gracefully
          }
        }

        // Restore additional non-default views
        const existingViews = await this.db.meta('views').where({ table_id: createdTable.id });
        const existingViewTitles = new Set(
          existingViews.map((v: any) => String(v.title || '').trim().toLowerCase()),
        );
        for (const sv of srcTable.views || []) {
          if (existingViewTitles.has(String(sv.title || '').trim().toLowerCase())) continue;
          try {
            const vid = generateShortId('vw');
            await this.db.meta('views').insert({
              id: vid,
              table_id: createdTable.id,
              title: sv.title,
              slug: `${slugify(sv.title || 'view')}-${vid.slice(-4)}`,
              type: sv.type || 'grid',
              lock_type: 'collaborative',
              owner_user_id: user.id,
              row_height: sv.row_height || 'short',
              expanded_record_mode: sv.expanded_record_mode || 'fields',
              meta_json: sv.meta_json ?? {},
              order_index: sv.order_index ?? 1,
            });
            viewsImported++;
          } catch {
            // ignore non-critical view insert conflict
          }
        }
      }

      // Pass 2: Restore Relations between imported tables
      for (const rel of srcBase.relations || []) {
        const newSrcId = oldToNewTableId.get(rel.source_table_id);
        const newTgtId = oldToNewTableId.get(rel.target_table_id);
        if (!newSrcId || !newTgtId) continue;
        try {
          await this.relationsService.createRelation(createdBase.id, user.id, {
            source_table_id: newSrcId,
            target_table_id: newTgtId,
            relation_type: (rel.relation_type || 'bt') as any,
            source_field_title: rel.source_field_title || 'Linked',
            target_field_title: rel.target_field_title || undefined,
          });
        } catch {
          // Skip if relation already exists or cannot be recreated
        }
      }

      // Pass 3: Restore Computed / Formula / Button / AI Prompt fields
      for (const srcTable of srcBase.tables || []) {
        const newTableId = oldToNewTableId.get(srcTable.id);
        if (!newTableId) continue;
        const computedFields = (srcTable.fields || []).filter(
          (f) =>
            f.uidt === UITypes.Formula ||
            f.uidt === UITypes.Button ||
            f.uidt === 'AiPrompt' ||
            f.uidt === 'AIPrompt',
        );
        for (const cf of computedFields) {
          try {
            await this.fieldsService.create(newTableId, user.id, {
              title: cf.title,
              uidt: cf.uidt as UITypes,
              options_json: cf.options_json ?? {},
            });
          } catch {
            // Skip invalid formula reference
          }
        }
      }

      // Pass 4: Insert scalar records
      for (const srcTable of srcBase.tables || []) {
        const newTableId = oldToNewTableId.get(srcTable.id);
        if (!newTableId || !Array.isArray(srcTable.records)) continue;
        for (const rec of srcTable.records) {
          const payload: Record<string, any> = {};
          for (const [k, v] of Object.entries(rec || {})) {
            if (k === '_orig_id' || k === '_nc_order') continue;
            if (v !== undefined) payload[k] = v;
          }
          if (Object.keys(payload).length === 0) continue;
          try {
            await this.recordsService.create(createdBase.id, newTableId, user, payload);
            recordsImported++;
          } catch {
            // Continue importing remaining records even if one row fails unique constraint
          }
        }
      }

      // Pass 5: Restore Docs, Dashboards, Workflows (disabled by default for safety)
      for (const doc of srcBase.docs || []) {
        try {
          const docId = generateShortId('doc');
          await this.db.meta('docs').insert({
            id: docId,
            base_id: createdBase.id,
            title: doc.title || 'Untitled Document',
            icon: doc.icon ?? 'file-text',
            content_json: doc.content_json ?? { type: 'doc', content: [] },
            content_markdown: doc.content_markdown ?? '',
            created_by: user.id,
          });
          docsImported++;
        } catch {
          // ignore
        }
      }

      for (const dash of srcBase.dashboards || []) {
        try {
          const dashId = generateShortId('dsh');
          await this.db.meta('dashboards').insert({
            id: dashId,
            base_id: createdBase.id,
            title: dash.title || 'Imported Dashboard',
            description: dash.description ?? null,
            layout_json: dash.layout_json ?? [],
            created_by: user.id,
          });
          for (const w of dash.widgets || []) {
            await this.db.meta('dashboard_widgets').insert({
              id: generateShortId('wdg'),
              dashboard_id: dashId,
              title: w.title || 'Widget',
              type: w.type || 'number',
              config_json: w.config_json ?? {},
              layout_json: w.layout_json ?? { x: 0, y: 0, w: 4, h: 3 },
            });
          }
          dashboardsImported++;
        } catch {
          // ignore
        }
      }

      for (const wf of srcBase.workflows || []) {
        try {
          await this.db.meta('workflows').insert({
            id: generateShortId('wf'),
            base_id: createdBase.id,
            title: wf.title || 'Imported Workflow',
            description: wf.description ?? null,
            trigger_type: wf.trigger_type || 'manual',
            trigger_config_json: wf.trigger_config_json ?? {},
            nodes_json: wf.nodes_json ?? [],
            edges_json: wf.edges_json ?? [],
            is_enabled: false,
            created_by: user.id,
          });
          workflowsImported++;
        } catch {
          // ignore
        }
      }
    }

    await this.audit.log({
      workspaceId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'snapshot',
      action: 'workspace.import_backup',
      resourceType: 'workspace',
      resourceId: workspaceId,
      metadata: { basesImported, tablesImported, recordsImported },
    });

    return {
      ok: true,
      basesImported,
      tablesImported,
      viewsImported,
      recordsImported,
      docsImported,
      dashboardsImported,
      workflowsImported,
      importedBaseIds,
    };
  }
}
