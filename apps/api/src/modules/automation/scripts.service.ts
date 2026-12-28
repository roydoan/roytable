import { Injectable, NotFoundException } from '@nestjs/common';
import {
  BUILTIN_SCRIPT_TEMPLATES,
  generateShortId,
  type ScriptDto,
} from '@nc/shared';
import {
  executeSandboxedScript,
  type ScriptBaseContext,
  type ScriptExecutionResult,
  type ScriptHostAdapter,
} from '@nc/script-runtime';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { RecordsService } from '../records/records.service';
import { AuditService } from '../security/audit.service';
import { SecurityService } from '../security/security.service';
import { TablesService } from '../tables/tables.service';

@Injectable()
export class ScriptsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly security: SecurityService,
    private readonly audit: AuditService,
    private readonly tablesService: TablesService,
    private readonly recordsService: RecordsService,
  ) {}

  listTemplates() {
    return BUILTIN_SCRIPT_TEMPLATES;
  }

  async listByBase(baseId: string, user: AuthenticatedUser): Promise<ScriptDto[]> {
    await this.security.resolveBaseAccess(baseId, user);
    return this.db
      .meta('scripts')
      .where({ base_id: baseId })
      .orderBy('updated_at', 'desc');
  }

  async getById(scriptId: string, user: AuthenticatedUser): Promise<ScriptDto> {
    const row = await this.db.meta('scripts').where({ id: scriptId }).first();
    if (!row) throw new NotFoundException('Script not found');
    await this.security.resolveBaseAccess(row.base_id, user);
    return row;
  }

  async create(
    baseId: string,
    user: AuthenticatedUser,
    dto: { title?: string; description?: string; code?: string; folder_id?: string | null; settings_json?: Record<string, any> },
  ): Promise<ScriptDto> {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    const [created] = await this.db
      .meta('scripts')
      .insert({
        id: generateShortId('scr'),
        base_id: baseId,
        folder_id: dto.folder_id ?? null,
        title: dto.title?.trim() || 'Untitled Script',
        description: dto.description || null,
        code: dto.code ?? `// RoyTable Scripting Sandbox\nconst tbl = base.tables[0];\noutput.markdown(\`### Base: **\${base.name}** (\${base.tables.length} tables)\`);`,
        settings_json: dto.settings_json || { timeoutMs: 5000 },
        created_by: user.id,
      })
      .returning('*');

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'schema',
      action: 'script.create',
      resourceType: 'script',
      resourceId: created.id,
      metadata: { title: created.title },
    });

    return created;
  }

  async update(
    scriptId: string,
    user: AuthenticatedUser,
    dto: { title?: string; description?: string; code?: string; settings_json?: Record<string, any> },
  ): Promise<ScriptDto> {
    const existing = await this.getById(scriptId, user);
    await this.security.assertSchemaWrite(existing.base_id, user);
    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.code !== undefined) patch.code = dto.code;
    if (dto.settings_json !== undefined) {
      patch.settings_json = { ...(existing.settings_json || {}), ...dto.settings_json };
    }
    const [updated] = await this.db
      .meta('scripts')
      .where({ id: scriptId })
      .update(patch)
      .returning('*');
    return updated;
  }

  async remove(scriptId: string, user: AuthenticatedUser) {
    const existing = await this.getById(scriptId, user);
    await this.security.assertSchemaWrite(existing.base_id, user);
    await this.db.meta('scripts').where({ id: scriptId }).del();
    return { deleted: true, id: scriptId };
  }

  async listRuns(scriptId: string, user: AuthenticatedUser) {
    await this.getById(scriptId, user);
    return this.db
      .meta('script_runs')
      .where({ script_id: scriptId })
      .orderBy('created_at', 'desc')
      .limit(50);
  }

  async runScript(
    baseId: string,
    user: AuthenticatedUser,
    dto: {
      scriptId?: string;
      code?: string;
      tableId?: string | null;
      viewId?: string | null;
      recordId?: string | number | null;
      inputs?: Record<string, any>;
      timeoutMs?: number;
    },
  ): Promise<{ run: any; result: ScriptExecutionResult }> {
    const ctx = await this.security.resolveBaseAccess(baseId, user);
    let scriptRow: ScriptDto | null = null;
    let sourceCode = dto.code ?? '';

    if (dto.scriptId) {
      scriptRow = await this.getById(dto.scriptId, user);
      if (!dto.code) sourceCode = scriptRow.code;
    }

    const tables = await this.tablesService.listByBase(baseId, user);
    const members = await this.db.knex
      .select('u.id', 'u.email', 'u.display_name as name')
      .from('_nc_meta.workspace_members as wm')
      .innerJoin('_nc_meta.users as u', 'wm.user_id', 'u.id')
      .where('wm.workspace_id', ctx.base.workspace_id);

    const baseCtx: ScriptBaseContext = {
      id: ctx.base.id,
      name: ctx.base.title,
      tables: tables.map((t: any) => ({
        id: t.id,
        name: t.title,
        fields: (t.fields || []).map((f: any) => ({
          id: f.id,
          name: f.title,
          type: f.uidt,
          options: f.options_json || {},
        })),
        views: (t.views || []).map((v: any) => ({
          id: v.id,
          name: v.title,
          type: v.type,
        })),
      })),
      collaborators: members,
    };

    const adapter: ScriptHostAdapter = {
      selectRecords: async (tableId: string, viewId?: string) => {
        if (viewId) {
          const res = await this.recordsService.listByView(baseId, tableId, viewId, user, {
            offset: 0,
            limit: 500,
          });
          return res.records;
        }
        const res = await this.recordsService.list(baseId, tableId, user, {
          offset: 0,
          limit: 500,
        });
        return res.records;
      },
      selectRecord: async (tableId: string, rowId: string | number) => {
        try {
          return await this.recordsService.getOne(baseId, tableId, rowId, user);
        } catch {
          return null;
        }
      },
      createRecord: async (tableId: string, fields: Record<string, any>) => {
        return (await this.recordsService.create(baseId, tableId, user, fields)) as Record<string, any>;
      },
      updateRecord: async (tableId: string, rowId: string | number, fields: Record<string, any>) => {
        return this.recordsService.update(baseId, tableId, rowId, user, fields);
      },
      deleteRecord: async (tableId: string, rowId: string | number) => {
        const res = await this.recordsService.softDelete(baseId, tableId, rowId, user);
        return { deleted: Boolean(res.deleted) };
      },
      createTable: async (name: string, fields?: any[]) => {
        const created = await this.tablesService.create(baseId, user, {
          title: name,
          columns: fields,
        });
        return {
          id: created.id,
          name: created.title,
          fields: (created.fields || []).map((f: any) => ({
            id: f.id,
            name: f.title,
            type: f.uidt,
            options: f.options_json || {},
          })),
          views: (created.views || []).map((v: any) => ({
            id: v.id,
            name: v.title,
            type: v.type,
          })),
        };
      },
    };

    const timeoutMs =
      dto.timeoutMs ?? Number(scriptRow?.settings_json?.timeoutMs || 5000);

    const result = await executeSandboxedScript({
      code: sourceCode,
      base: baseCtx,
      adapter,
      cursor: {
        activeTableId: dto.tableId ?? null,
        activeViewId: dto.viewId ?? null,
        activeRecordId: dto.recordId ?? null,
      },
      inputs: dto.inputs || {},
      timeoutMs,
    });

    const status = result.timedOut ? 'timeout' : result.ok ? 'succeeded' : 'failed';
    const [run] = await this.db
      .meta('script_runs')
      .insert({
        id: generateShortId('scrr'),
        script_id: scriptRow?.id ?? null,
        base_id: baseId,
        status,
        outputs_json: JSON.stringify(result.outputs || []),
        logs_json: JSON.stringify(result.logs || []),
        error_message: result.error ?? null,
        duration_ms: result.durationMs,
        actor_id: user.id,
      })
      .returning('*');

    return { run, result };
  }
}
