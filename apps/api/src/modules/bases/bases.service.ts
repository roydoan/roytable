import { Injectable, NotFoundException } from '@nestjs/common';
import { generateShortId, slugify } from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../security/audit.service';
import { SecurityService } from '../security/security.service';
import { WorkspacesService } from '../workspaces/workspaces.service';
import {
  CreateBaseDto,
  CreateSidebarSectionDto,
  UpdateBaseDto,
  UpdateSidebarSectionDto,
} from './dto/base.dto';

@Injectable()
export class BasesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly workspacesService: WorkspacesService,
    private readonly security: SecurityService,
    private readonly audit: AuditService,
  ) {}

  private projectSchemaName(baseId: string): string {
    const clean = baseId.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    return `proj_${clean}`.slice(0, 63);
  }

  private quoteIdent(ident: string): string {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(ident)) {
      throw new NotFoundException(`Unsafe SQL identifier: ${ident}`);
    }
    return `"${ident}"`;
  }

  async listByWorkspace(workspaceId: string, userOrId: AuthenticatedUser | string) {
    const userId = typeof userOrId === 'string' ? userOrId : userOrId.id;
    await this.workspacesService.assertMembership(workspaceId, userId);
    const bases = await this.db.knex
      .select('b.*', 'w.title as workspace_title')
      .from('_nc_meta.bases as b')
      .innerJoin('_nc_meta.workspaces as w', 'w.id', 'b.workspace_id')
      .where('b.workspace_id', workspaceId)
      .whereNull('b.deleted_at')
      .orderByRaw('COALESCE(b.last_opened_at, b.updated_at, b.created_at) DESC');
    return this.security.filterAccessibleBases(bases, userOrId);
  }

  async listAllForUser(userOrId: AuthenticatedUser | string) {
    const userId = typeof userOrId === 'string' ? userOrId : userOrId.id;
    const bases = await this.db.knex
      .select('b.*', 'w.title as workspace_title')
      .from('_nc_meta.bases as b')
      .innerJoin('_nc_meta.workspaces as w', 'w.id', 'b.workspace_id')
      .innerJoin('_nc_meta.workspace_members as wm', 'b.workspace_id', 'wm.workspace_id')
      .where('wm.user_id', userId)
      .whereNull('b.deleted_at')
      .orderByRaw('COALESCE(b.last_opened_at, b.updated_at, b.created_at) DESC');
    return this.security.filterAccessibleBases(bases, userOrId);
  }

  async listTrashedForUser(userOrId: AuthenticatedUser | string) {
    const userId = typeof userOrId === 'string' ? userOrId : userOrId.id;
    return this.db.knex
      .select('b.*', 'w.title as workspace_title')
      .from('_nc_meta.bases as b')
      .innerJoin('_nc_meta.workspaces as w', 'w.id', 'b.workspace_id')
      .innerJoin('_nc_meta.workspace_members as wm', 'b.workspace_id', 'wm.workspace_id')
      .where('wm.user_id', userId)
      .whereNotNull('b.deleted_at')
      .orderBy('b.deleted_at', 'desc');
  }

  async getById(baseId: string, userOrId: AuthenticatedUser | string, touchOpened = false) {
    const ctx = await this.security.resolveBaseAccess(baseId, userOrId);
    if (touchOpened) {
      void this.db
        .meta('bases')
        .where({ id: baseId })
        .update({ last_opened_at: new Date() })
        .catch(() => undefined);
    }
    return ctx.base;
  }

  async create(workspaceId: string, userId: string, dto: CreateBaseDto) {
    await this.workspacesService.assertMembership(workspaceId, userId);
    const baseId = generateShortId('prj');
    const slug = `${slugify(dto.title)}-${baseId.slice(-4)}`;

    const [created] = await this.db
      .meta('bases')
      .insert({
        id: baseId,
        workspace_id: workspaceId,
        title: dto.title.trim(),
        slug,
        icon: dto.icon || 'database',
        color: dto.color || '#3366FF',
        is_private: Boolean(dto.is_private),
        created_by: userId,
      })
      .returning('*');

    // Create default initial table entry in sidebar_sections
    await this.db.meta('sidebar_sections').insert({
      id: generateShortId('sec'),
      base_id: baseId,
      parent_folder_id: null,
      entity_type: 'table',
      entity_id: generateShortId('tbl'),
      title: 'Table 1',
      order_index: 1,
    });

    return created;
  }

  async update(baseId: string, userId: string, dto: UpdateBaseDto) {
    const base = await this.getById(baseId, userId);
    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.workspace_id !== undefined && dto.workspace_id !== base.workspace_id) {
      await this.workspacesService.assertMembership(dto.workspace_id, userId);
      patch.workspace_id = dto.workspace_id;
    }
    if (dto.icon !== undefined) patch.icon = dto.icon;
    if (dto.color !== undefined) patch.color = dto.color;
    if (dto.is_private !== undefined) patch.is_private = dto.is_private;
    if (dto.is_starred !== undefined) patch.is_starred = Boolean(dto.is_starred);
    if (dto.data_display_json !== undefined) {
      patch.data_display_json = {
        ...(base.data_display_json || {}),
        ...dto.data_display_json,
      };
    }
    if (dto.variables_json !== undefined) {
      patch.variables_json = dto.variables_json;
    }

    const [updated] = await this.db
      .meta('bases')
      .where({ id: baseId })
      .update(patch)
      .returning('*');

    if (dto.is_private !== undefined) {
      await this.audit.log({
        workspaceId: base.workspace_id,
        baseId,
        actorId: userId,
        category: 'acl',
        action: dto.is_private ? 'base.set_private' : 'base.set_workspace_shared',
        resourceType: 'base',
        resourceId: baseId,
        metadata: { is_private: dto.is_private },
      });
    }
    return updated;
  }

  async softDelete(baseId: string, userId: string) {
    await this.getById(baseId, userId);
    await this.db
      .meta('bases')
      .where({ id: baseId })
      .update({ deleted_at: new Date(), updated_at: new Date() });
    return { deleted: true, id: baseId };
  }

  async restore(baseId: string, userId: string) {
    const base = await this.db.meta('bases').where({ id: baseId }).first();
    if (!base) throw new NotFoundException('Base not found');
    await this.workspacesService.assertMembership(base.workspace_id, userId);
    const [restored] = await this.db
      .meta('bases')
      .where({ id: baseId })
      .update({ deleted_at: null, updated_at: new Date() })
      .returning('*');
    return restored;
  }

  async permanentDelete(baseId: string, userId: string) {
    const base = await this.db.meta('bases').where({ id: baseId }).first();
    if (!base) throw new NotFoundException('Base not found');
    await this.workspacesService.assertMembership(base.workspace_id, userId);

    const schema = this.projectSchemaName(baseId);
    await this.db.knex.raw(`DROP SCHEMA IF EXISTS ${this.quoteIdent(schema)} CASCADE`);
    await this.db.meta('bases').where({ id: baseId }).del();
    return { deleted: true, permanent: true, id: baseId };
  }

  async duplicate(baseId: string, userId: string) {
    const srcBase = await this.getById(baseId, userId);
    const newBaseId = generateShortId('prj');
    const newTitle = `${srcBase.title} (Copy)`;
    const newSlug = `${slugify(newTitle)}-${newBaseId.slice(-4)}`;

    const [newBase] = await this.db
      .meta('bases')
      .insert({
        id: newBaseId,
        workspace_id: srcBase.workspace_id,
        title: newTitle,
        slug: newSlug,
        icon: srcBase.icon || 'database',
        color: srcBase.color || '#166EE1',
        is_private: Boolean(srcBase.is_private),
        is_starred: false,
        data_display_json: srcBase.data_display_json || {},
        variables_json: srcBase.variables_json || {},
        created_by: userId,
        last_opened_at: new Date(),
      })
      .returning('*');

    const srcSchema = this.projectSchemaName(baseId);
    const dstSchema = this.projectSchemaName(newBaseId);
    const qSrcSchema = this.quoteIdent(srcSchema);
    const qDstSchema = this.quoteIdent(dstSchema);

    await this.db.knex.raw(`CREATE SCHEMA IF NOT EXISTS ${qDstSchema}`);
    await this.db.knex.raw(`
      CREATE OR REPLACE FUNCTION ${qDstSchema}.nc_refresh_search_text()
      RETURNS trigger AS $$
      DECLARE
        txt text;
      BEGIN
        SELECT string_agg(val, ' ')
        INTO txt
        FROM jsonb_each_text(
          to_jsonb(NEW) - ARRAY['_nc_search_text', 'nc_deleted_at', 'nc_order']
        ) AS kv(k, val)
        WHERE val IS NOT NULL AND val <> '';
        NEW._nc_search_text := COALESCE(txt, '');
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);

    const srcTables = await this.db
      .meta('tables')
      .where({ base_id: baseId })
      .orderBy('order_index', 'asc');

    const tableIdMap = new Map<string, string>();
    const fieldIdMap = new Map<string, string>();

    for (const tbl of srcTables) {
      const newTableId = generateShortId('tbl');
      tableIdMap.set(tbl.id, newTableId);

      await this.db.meta('tables').insert({
        id: newTableId,
        base_id: newBaseId,
        source_id: tbl.source_id ?? null,
        external_schema: tbl.external_schema ?? null,
        pk_column_name: tbl.pk_column_name || 'id',
        table_name: tbl.table_name,
        title: tbl.title,
        description: tbl.description ?? null,
        display_field_id: null,
        order_index: tbl.order_index ?? 1,
      });

      // Clone physical table + rows (non-external tables)
      if (!tbl.source_id && /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tbl.table_name)) {
        const hasPhys = await this.db
          .knex('information_schema.tables')
          .where({ table_schema: srcSchema, table_name: tbl.table_name })
          .first();
        if (hasPhys) {
          const qTbl = this.quoteIdent(tbl.table_name);
          await this.db.knex.raw(
            `CREATE TABLE ${qDstSchema}.${qTbl} (LIKE ${qSrcSchema}.${qTbl} INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES)`,
          );
          await this.db.knex.raw(
            `INSERT INTO ${qDstSchema}.${qTbl} SELECT * FROM ${qSrcSchema}.${qTbl} WHERE nc_deleted_at IS NULL`,
          );
          const seqName = this.quoteIdent(`${tbl.table_name}_id_seq`);
          await this.db.knex
            .raw(`CREATE SEQUENCE IF NOT EXISTS ${qDstSchema}.${seqName}`)
            .catch(() => undefined);
          await this.db.knex
            .raw(
              `SELECT setval('${dstSchema}.${tbl.table_name}_id_seq', COALESCE((SELECT MAX(id) FROM ${qDstSchema}.${qTbl}), 0) + 1, false)`,
            )
            .catch(() => undefined);
          await this.db.knex
            .raw(
              `ALTER TABLE ${qDstSchema}.${qTbl} ALTER COLUMN id SET DEFAULT nextval('${dstSchema}.${tbl.table_name}_id_seq')`,
            )
            .catch(() => undefined);
          const trgName = this.quoteIdent(`trg_${tbl.table_name}_search_text`.slice(0, 60));
          await this.db.knex.raw(`
            CREATE TRIGGER ${trgName}
            BEFORE INSERT OR UPDATE ON ${qDstSchema}.${qTbl}
            FOR EACH ROW
            EXECUTE FUNCTION ${qDstSchema}.nc_refresh_search_text()
          `);
        }
      }

      const srcFields = await this.db
        .meta('fields')
        .where({ table_id: tbl.id })
        .orderBy('order_index', 'asc');

      let newDisplayFieldId: string | null = null;
      for (const f of srcFields) {
        const newFieldId = generateShortId('fld');
        fieldIdMap.set(f.id, newFieldId);
        if (tbl.display_field_id === f.id || f.is_display_value) {
          newDisplayFieldId = newFieldId;
        }
        await this.db.meta('fields').insert({
          id: newFieldId,
          table_id: newTableId,
          column_name: f.column_name,
          title: f.title,
          description: f.description ?? null,
          uidt: f.uidt,
          dt: f.dt,
          is_pk: Boolean(f.is_pk),
          is_display_value: Boolean(f.is_display_value),
          is_unique: Boolean(f.is_unique),
          is_computed: Boolean(f.is_computed),
          is_system: Boolean(f.is_system),
          default_value_json: f.default_value_json ?? null,
          options_json: f.options_json ?? {},
          order_index: f.order_index ?? 1,
        });
      }

      if (newDisplayFieldId) {
        await this.db
          .meta('tables')
          .where({ id: newTableId })
          .update({ display_field_id: newDisplayFieldId });
      }

      const srcViews = await this.db
        .meta('views')
        .where({ table_id: tbl.id })
        .orderBy('order_index', 'asc');

      for (const vw of srcViews) {
        const newViewId = generateShortId('vw');
        const { id: _oldVwId, table_id: _oldTblId, created_at: _c1, updated_at: _u1, ...vwRest } = vw;
        await this.db.meta('views').insert({
          ...vwRest,
          id: newViewId,
          table_id: newTableId,
        });

        const srcVf = await this.db.meta('view_fields').where({ view_id: vw.id });
        for (const vf of srcVf) {
          const mappedFieldId = fieldIdMap.get(vf.field_id);
          if (!mappedFieldId) continue;
          const { id: _oldVfId, view_id: _oldV1, field_id: _oldF1, created_at: _c2, updated_at: _u2, ...vfRest } = vf;
          await this.db.meta('view_fields').insert({
            ...vfRest,
            id: generateShortId('vf'),
            view_id: newViewId,
            field_id: mappedFieldId,
          });
        }

        const srcSorts = await this.db.meta('view_sorts').where({ view_id: vw.id });
        for (const s of srcSorts) {
          const mappedFieldId = fieldIdMap.get(s.field_id);
          if (!mappedFieldId) continue;
          const { id: _oldSId, view_id: _oldV2, field_id: _oldF2, created_at: _c3, updated_at: _u3, ...sRest } = s;
          await this.db.meta('view_sorts').insert({
            ...sRest,
            id: generateShortId('srt'),
            view_id: newViewId,
            field_id: mappedFieldId,
          });
        }

        const srcGroups = await this.db.meta('view_groups').where({ view_id: vw.id });
        for (const g of srcGroups) {
          const mappedFieldId = fieldIdMap.get(g.field_id);
          if (!mappedFieldId) continue;
          const { id: _oldGId, view_id: _oldV3, field_id: _oldF3, created_at: _c4, updated_at: _u4, ...gRest } = g;
          await this.db.meta('view_groups').insert({
            ...gRest,
            id: generateShortId('grp'),
            view_id: newViewId,
            field_id: mappedFieldId,
          });
        }
      }
    }

    const srcSections = await this.db
      .meta('sidebar_sections')
      .where({ base_id: baseId })
      .orderBy('order_index', 'asc');
    for (const sec of srcSections) {
      await this.db.meta('sidebar_sections').insert({
        id: generateShortId('sec'),
        base_id: newBaseId,
        parent_folder_id: null,
        entity_type: sec.entity_type,
        entity_id:
          sec.entity_type === 'table' && sec.entity_id
            ? (tableIdMap.get(sec.entity_id) ?? sec.entity_id)
            : sec.entity_id,
        title: sec.title,
        order_index: sec.order_index ?? 1,
      });
    }

    return newBase;
  }

  async listSections(baseId: string, userId: string) {
    await this.getById(baseId, userId);
    return this.db
      .meta('sidebar_sections')
      .where({ base_id: baseId })
      .orderBy('order_index', 'asc')
      .orderBy('created_at', 'asc');
  }

  async createSection(baseId: string, userId: string, dto: CreateSidebarSectionDto) {
    await this.getById(baseId, userId);

    const maxRow = await this.db
      .meta('sidebar_sections')
      .where({ base_id: baseId })
      .max<{ max: number | null }>('order_index as max')
      .first();

    const entityType = dto.entity_type || 'folder';
    let entityId = dto.entity_id ?? null;
    if (!entityId && entityType !== 'folder') {
      const prefixMap = {
        table: 'tbl',
        document: 'doc',
        dashboard: 'dsh',
        sync: 'tbl',
      } as const;
      entityId = generateShortId(prefixMap[entityType]);
    }

    const [created] = await this.db
      .meta('sidebar_sections')
      .insert({
        id: generateShortId('sec'),
        base_id: baseId,
        parent_folder_id: dto.parent_folder_id ?? null,
        entity_type: entityType,
        entity_id: entityId,
        title: dto.title.trim(),
        order_index: dto.order_index ?? Number(maxRow?.max || 0) + 1,
      })
      .returning('*');

    return created;
  }

  async updateSection(
    baseId: string,
    sectionId: string,
    userId: string,
    dto: UpdateSidebarSectionDto,
  ) {
    await this.getById(baseId, userId);
    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.parent_folder_id !== undefined) patch.parent_folder_id = dto.parent_folder_id;
    if (dto.order_index !== undefined) patch.order_index = dto.order_index;

    const [updated] = await this.db
      .meta('sidebar_sections')
      .where({ id: sectionId, base_id: baseId })
      .update(patch)
      .returning('*');
    if (!updated) throw new NotFoundException('Sidebar section not found');
    return updated;
  }

  async deleteSection(baseId: string, sectionId: string, userId: string) {
    await this.getById(baseId, userId);
    const deleted = await this.db
      .meta('sidebar_sections')
      .where({ id: sectionId, base_id: baseId })
      .del();
    if (!deleted) throw new NotFoundException('Sidebar section not found');
    return { deleted: true, id: sectionId };
  }
}
