import { Injectable, NotFoundException } from '@nestjs/common';
import { FIELD_TYPE_MAP, generateShortId, SELECT_PALETTE, slugify, UITypes } from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { BasesService } from '../bases/bases.service';
import { DdlService } from '../datasources/ddl.service';
import { AuditService } from '../security/audit.service';
import { SecurityService } from '../security/security.service';
import { CreateTableDto, UpdateTableDto } from './dto/table.dto';

@Injectable()
export class TablesService {
  constructor(
    private readonly db: DatabaseService,
    private readonly basesService: BasesService,
    private readonly ddl: DdlService,
    private readonly security: SecurityService,
    private readonly audit: AuditService,
  ) {}

  async ensureInternalDataSource(baseId: string): Promise<string> {
    const existing = await this.db
      .meta('data_sources')
      .where({ base_id: baseId, is_internal: true })
      .first();
    if (existing) return existing.id;

    const id = generateShortId('src');
    await this.db.meta('data_sources').insert({
      id,
      base_id: baseId,
      alias: 'Primary PostgreSQL',
      type: 'pg',
      is_internal: true,
      status: 'connected',
    });
    return id;
  }

  async listByBase(baseId: string, userOrId: AuthenticatedUser | string) {
    const userId = typeof userOrId === 'string' ? userOrId : userOrId.id;
    const ctx = await this.security.resolveBaseAccess(baseId, userOrId);
    const tables = await this.db
      .meta('tables')
      .where({ base_id: baseId, is_m2m_junction: false })
      .orderBy('order_index', 'asc')
      .orderBy('created_at', 'asc');

    if (tables.length === 0) return [];
    const tableIds = tables.map((t: any) => t.id);

    const [fields, views, viewFolders] = await Promise.all([
      this.db
        .meta('fields')
        .whereIn('table_id', tableIds)
        .orderBy('order_index', 'asc')
        .orderBy('created_at', 'asc'),
      this.db
        .meta('views')
        .whereIn('table_id', tableIds)
        .orderBy('order_index', 'asc')
        .orderBy('created_at', 'asc'),
      this.db
        .meta('view_folders')
        .whereIn('table_id', tableIds)
        .orderBy('order_index', 'asc')
        .orderBy('created_at', 'asc')
        .catch(() => []),
    ]);

    const visibleTables: any[] = [];
    for (const tbl of tables) {
      const tblPerms = await this.security.resolveResourcePermissions(ctx, 'table', tbl.id);
      if (!tblPerms.can_view) continue;

      const tFields = fields.filter((f: any) => f.table_id === tbl.id);
      const { visibleFields } = await this.security.getFieldAcl(ctx, tFields);

      const candidateViews = views.filter(
        (v: any) =>
          v.table_id === tbl.id && (v.lock_type !== 'personal' || v.owner_user_id === userId),
      );
      const visibleViews: any[] = [];
      for (const vw of candidateViews) {
        const vwPerms = await this.security.resolveResourcePermissions(ctx, 'view', vw.id);
        if (vwPerms.can_view) visibleViews.push(vw);
      }

      visibleTables.push({
        ...tbl,
        fields: visibleFields,
        views: visibleViews,
        viewFolders: viewFolders.filter((vf: any) => vf.table_id === tbl.id),
      });
    }

    return visibleTables;
  }

  async getById(tableId: string, userOrId: AuthenticatedUser | string) {
    const userId = typeof userOrId === 'string' ? userOrId : userOrId.id;
    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    const { ctx } = await this.security.assertTableAction(table.base_id, tableId, userOrId, 'view');

    const [fields, views, relations, viewFolders] = await Promise.all([
      this.db
        .meta('fields')
        .where({ table_id: tableId })
        .orderBy('order_index', 'asc')
        .orderBy('created_at', 'asc'),
      this.db
        .meta('views')
        .where({ table_id: tableId })
        .orderBy('order_index', 'asc')
        .orderBy('created_at', 'asc'),
      this.db
        .meta('relations')
        .where({ source_table_id: tableId })
        .orWhere({ target_table_id: tableId }),
      this.db
        .meta('view_folders')
        .where({ table_id: tableId })
        .orderBy('order_index', 'asc')
        .orderBy('created_at', 'asc')
        .catch(() => []),
    ]);

    const { visibleFields } = await this.security.getFieldAcl(ctx, fields);
    const visibleViews: any[] = [];
    for (const vw of views) {
      if (vw.lock_type === 'personal' && vw.owner_user_id !== userId) continue;
      const vwPerms = await this.security.resolveResourcePermissions(ctx, 'view', vw.id);
      if (vwPerms.can_view) visibleViews.push(vw);
    }

    return {
      ...table,
      fields: visibleFields,
      views: visibleViews,
      viewFolders,
      relations,
    };
  }

  async create(baseId: string, userOrId: AuthenticatedUser | string, dto: CreateTableDto) {
    const userId = typeof userOrId === 'string' ? userOrId : userOrId.id;
    const ctx = await this.security.assertSchemaWrite(baseId, userOrId);
    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: userId,
      category: 'schema',
      action: 'table.create',
      resourceType: 'table',
      metadata: { title: dto.title },
    });
    const sourceId = await this.ensureInternalDataSource(baseId);
    const tableId = generateShortId('tbl');

    const baseTableName = this.ddl.sanitizeIdentifier(dto.title, 'tbl');
    const existingName = await this.db
      .meta('tables')
      .where({ base_id: baseId, table_name: baseTableName })
      .first();
    const tableName = existingName
      ? `${baseTableName}_${tableId.slice(-4)}`.slice(0, 56)
      : baseTableName;

    // 1. Create physical PostgreSQL table in proj_<baseId> with pg_trgm search trigger
    await this.ddl.createPhysicalTable(baseId, tableName);

    const maxOrderRow = await this.db
      .meta('tables')
      .where({ base_id: baseId })
      .max<{ max: number | null }>('order_index as max')
      .first();

    // 2. Insert table metadata
    const [createdTable] = await this.db
      .meta('tables')
      .insert({
        id: tableId,
        base_id: baseId,
        source_id: sourceId,
        table_name: tableName,
        title: dto.title.trim(),
        description: dto.description ?? null,
        is_m2m_junction: false,
        search_indexed: true,
        order_index: Number(maxOrderRow?.max || 0) + 1,
      })
      .returning('*');

    // 3. Create initial columns (default: Title SingleLineText)
    const initialCols =
      dto.columns && dto.columns.length > 0
        ? dto.columns
        : [{ title: 'Title', uidt: UITypes.SingleLineText, is_display_value: true }];

    const createdFields: any[] = [];
    const usedColNames = new Set<string>();
    let displayFieldId: string | null = null;

    for (let i = 0; i < initialCols.length; i++) {
      const col = initialCols[i];
      const uidt = (col.uidt || UITypes.SingleLineText) as UITypes;
      const def = FIELD_TYPE_MAP[uidt];
      const fieldId = generateShortId('fld');

      let colName = this.ddl.sanitizeIdentifier(col.title, 'col');
      if (usedColNames.has(colName)) {
        colName = `${colName}_${i + 1}`.slice(0, 56);
      }
      usedColNames.add(colName);

      const options = { ...(col.options_json || {}) };
      if (
        (uidt === UITypes.SingleSelect || uidt === UITypes.MultiSelect) &&
        Array.isArray(options.options)
      ) {
        options.options = options.options.map((opt: any, idx: number) => {
          const swatch = SELECT_PALETTE[idx % SELECT_PALETTE.length];
          return {
            id: opt.id || generateShortId('fld', 6),
            title: String(opt.title ?? opt),
            color: opt.color || swatch.bg,
            textColor: opt.textColor || swatch.text,
          };
        });
      }

      const dt = await this.ddl.addPhysicalColumn(baseId, tableName, colName, uidt, {
        isUnique: Boolean(col.is_unique),
        defaultValue: col.default_value_json,
      });

      const isDisplay = col.is_display_value ?? i === 0;
      if (isDisplay && !displayFieldId) displayFieldId = fieldId;

      const [fieldRow] = await this.db
        .meta('fields')
        .insert({
          id: fieldId,
          table_id: tableId,
          column_name: colName,
          title: col.title.trim(),
          uidt,
          dt,
          is_pk: false,
          is_display_value: isDisplay,
          is_unique: Boolean(col.is_unique),
          is_computed: Boolean(def?.isComputed),
          is_system: Boolean(def?.isSystem),
          default_value_json: col.default_value_json ?? null,
          options_json: options,
          order_index: i + 1,
        })
        .returning('*');

      createdFields.push(fieldRow);
    }

    if (displayFieldId) {
      await this.db
        .meta('tables')
        .where({ id: tableId })
        .update({ display_field_id: displayFieldId });
      createdTable.display_field_id = displayFieldId;
    }

    // 4. Create default Grid view + view_fields
    const viewId = generateShortId('vw');
    const [defaultView] = await this.db
      .meta('views')
      .insert({
        id: viewId,
        table_id: tableId,
        title: dto.title.trim(),
        slug: slugify(`${dto.title}-grid`),
        type: 'grid',
        lock_type: 'collaborative',
        row_height: 'short',
        expanded_record_mode: 'fields',
        meta_json: {},
        order_index: 1,
      })
      .returning('*');

    for (let i = 0; i < createdFields.length; i++) {
      await this.db.meta('view_fields').insert({
        id: generateShortId('vf'),
        view_id: viewId,
        field_id: createdFields[i].id,
        show: true,
        width: 180,
        is_frozen: i === 0,
        order_index: i + 1,
        aggregation: 'none',
        form_meta_json: {},
      });
    }

    // 5. Add sidebar_sections entry so the table appears immediately in the Base sidebar
    const maxSec = await this.db
      .meta('sidebar_sections')
      .where({ base_id: baseId })
      .max<{ max: number | null }>('order_index as max')
      .first();

    await this.db.meta('sidebar_sections').insert({
      id: generateShortId('sec'),
      base_id: baseId,
      parent_folder_id: dto.parent_folder_id ?? null,
      entity_type: 'table',
      entity_id: tableId,
      title: dto.title.trim(),
      order_index: Number(maxSec?.max || 0) + 1,
    });

    return {
      ...createdTable,
      fields: createdFields,
      views: [defaultView],
    };
  }

  async update(tableId: string, userId: string, dto: UpdateTableDto) {
    const existing = await this.getById(tableId, userId);
    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.display_field_id !== undefined) {
      patch.display_field_id = dto.display_field_id;
      await this.db.meta('fields').where({ table_id: tableId }).update({ is_display_value: false });
      await this.db
        .meta('fields')
        .where({ id: dto.display_field_id, table_id: tableId })
        .update({ is_display_value: true });
    }

    const [updated] = await this.db
      .meta('tables')
      .where({ id: tableId })
      .update(patch)
      .returning('*');

    if (dto.title !== undefined) {
      await this.db
        .meta('sidebar_sections')
        .where({ base_id: existing.base_id, entity_id: tableId })
        .update({ title: dto.title.trim(), updated_at: new Date() });
    }

    return updated;
  }

  async remove(tableId: string, userId: string) {
    const table = await this.getById(tableId, userId);

    // Drop any M2M junction tables attached to this table
    const mmRelations = await this.db
      .meta('relations')
      .where({ relation_type: 'mm' })
      .andWhere((qb) => qb.where({ source_table_id: tableId }).orWhere({ target_table_id: tableId }));

    for (const rel of mmRelations) {
      if (rel.junction_table_name) {
        await this.ddl.dropM2MJunctionTable(table.base_id, rel.junction_table_name);
      }
    }

    await this.ddl.dropPhysicalTable(table.base_id, table.table_name);
    await this.db.meta('sidebar_sections').where({ base_id: table.base_id, entity_id: tableId }).del();
    await this.db.meta('tables').where({ id: tableId }).del();

    return { deleted: true, id: tableId };
  }
}
