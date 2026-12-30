import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateShortId, slugify } from '@nc/shared';
import { DatabaseService } from '../../database/database.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { BasesService } from '../bases/bases.service';

@Injectable()
export class ViewsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly basesService: BasesService,
    private readonly realtime: RealtimeGateway,
  ) {}

  private async getTableAuthorized(tableId: string, userId: string) {
    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    await this.basesService.getById(table.base_id, userId);
    return table;
  }

  private async getViewAuthorized(viewId: string, userId: string, requireWritable = false) {
    const view = await this.db.meta('views').where({ id: viewId }).first();
    if (!view) throw new NotFoundException('View not found');
    const table = await this.getTableAuthorized(view.table_id, userId);

    // Personal view enforcement
    if (view.lock_type === 'personal' && view.owner_user_id && view.owner_user_id !== userId) {
      throw new ForbiddenException('This personal view is private to its owner');
    }

    // Locked view enforcement
    if (requireWritable && view.lock_type === 'locked') {
      throw new ForbiddenException('This view is locked. Unlock it before modifying view configuration.');
    }

    return { view, table };
  }

  async listByTable(tableId: string, userId: string) {
    await this.getTableAuthorized(tableId, userId);
    const all = await this.db
      .meta('views')
      .where({ table_id: tableId })
      .orderBy('order_index', 'asc')
      .orderBy('created_at', 'asc');
    return all.filter((v: any) => v.lock_type !== 'personal' || v.owner_user_id === userId);
  }

  async createView(
    tableId: string,
    userId: string,
    dto: {
      title: string;
      type: string;
      lock_type?: string;
      folder_id?: string | null;
      row_height?: string;
      meta_json?: Record<string, any>;
    },
  ) {
    const table = await this.getTableAuthorized(tableId, userId);
    const maxRow = await this.db
      .meta('views')
      .where({ table_id: tableId })
      .max<{ max: number | null }>('order_index as max')
      .first();

    const viewId = generateShortId('vw');
    const [view] = await this.db
      .meta('views')
      .insert({
        id: viewId,
        table_id: tableId,
        folder_id: dto.folder_id ?? null,
        title: dto.title.trim(),
        slug: slugify(`${dto.title}-${viewId.slice(-4)}`),
        type: dto.type || 'grid',
        lock_type: dto.lock_type || 'collaborative',
        owner_user_id: userId,
        row_height: dto.row_height || 'short',
        expanded_record_mode: 'fields',
        meta_json: dto.meta_json || {},
        order_index: Number(maxRow?.max || 0) + 1,
      })
      .returning('*');

    const fields = await this.db
      .meta('fields')
      .where({ table_id: tableId })
      .orderBy('order_index', 'asc');

    for (let i = 0; i < fields.length; i++) {
      await this.db.meta('view_fields').insert({
        id: generateShortId('vf'),
        view_id: viewId,
        field_id: fields[i].id,
        show: true,
        width: 180,
        is_frozen: i === 0,
        order_index: i + 1,
        aggregation: 'none',
        form_meta_json: {},
      });
    }

    this.realtime.emitSchemaEvent(table.base_id, { kind: 'view_created', tableId, view });
    return view;
  }

  async getViewConfig(viewId: string, userId: string) {
    const { view, table } = await this.getViewAuthorized(viewId, userId, false);
    const [viewFields, filters, sorts, groups, colorRules] = await Promise.all([
      this.db.meta('view_fields').where({ view_id: viewId }).orderBy('order_index', 'asc'),
      this.db.meta('view_filters').where({ view_id: viewId }).orderBy('order_index', 'asc'),
      this.db.meta('view_sorts').where({ view_id: viewId }).orderBy('order_index', 'asc'),
      this.db.meta('view_groups').where({ view_id: viewId }).orderBy('order_index', 'asc'),
      this.db.meta('view_color_rules').where({ view_id: viewId }).orderBy('order_index', 'asc'),
    ]);

    return {
      view,
      table_id: table.id,
      base_id: table.base_id,
      viewFields,
      filters,
      sorts,
      groups,
      colorRules,
    };
  }

  async updateView(
    viewId: string,
    userId: string,
    dto: {
      title?: string;
      folder_id?: string | null;
      row_height?: string;
      expanded_record_mode?: string;
      lock_type?: string;
      meta_json?: Record<string, any>;
    },
  ) {
    // Allow locking/unlocking (with optional lockReason in meta_json) or moving between view sections even when locked
    const isLockToggleOnly =
      dto.lock_type !== undefined &&
      dto.title === undefined &&
      dto.row_height === undefined &&
      dto.folder_id === undefined;

    const isFolderMoveOnly =
      dto.folder_id !== undefined &&
      dto.title === undefined &&
      dto.row_height === undefined &&
      dto.meta_json === undefined &&
      dto.lock_type === undefined;

    const { view, table } = await this.getViewAuthorized(
      viewId,
      userId,
      !(isLockToggleOnly || isFolderMoveOnly),
    );

    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.folder_id !== undefined) patch.folder_id = dto.folder_id;
    if (dto.row_height !== undefined) patch.row_height = dto.row_height;
    if (dto.expanded_record_mode !== undefined) patch.expanded_record_mode = dto.expanded_record_mode;
    if (dto.lock_type !== undefined) {
      if (!['collaborative', 'locked', 'personal'].includes(dto.lock_type)) {
        throw new BadRequestException('Invalid lock_type');
      }
      patch.lock_type = dto.lock_type;
      if (dto.lock_type === 'personal' && !view.owner_user_id) {
        patch.owner_user_id = userId;
      }
    }
    if (dto.meta_json !== undefined) {
      patch.meta_json = { ...(view.meta_json || {}), ...dto.meta_json };
    }

    const [updated] = await this.db
      .meta('views')
      .where({ id: viewId })
      .update(patch)
      .returning('*');

    this.realtime.emitSchemaEvent(table.base_id, { kind: 'view_updated', view: updated });
    return updated;
  }

  async deleteView(viewId: string, userId: string) {
    const { table } = await this.getViewAuthorized(viewId, userId, true);
    await this.db.meta('views').where({ id: viewId }).del();
    this.realtime.emitSchemaEvent(table.base_id, { kind: 'view_deleted', viewId });
    return { deleted: true, id: viewId };
  }

  // ---- COPY VIEW CONFIG & DUPLICATE VIEW (M3.5) ----
  async copyViewConfig(
    sourceViewId: string,
    targetViewId: string,
    userId: string,
    options: {
      copyFields?: boolean;
      copyFilters?: boolean;
      copySorts?: boolean;
      copyGroups?: boolean;
      copyColorRules?: boolean;
      copyMeta?: boolean;
    } = {},
  ) {
    const src = await this.getViewAuthorized(sourceViewId, userId, false);
    const tgt = await this.getViewAuthorized(targetViewId, userId, true);
    if (src.view.table_id !== tgt.view.table_id) {
      throw new BadRequestException('Cannot copy view configuration across different tables');
    }

    const copyFields = options.copyFields !== false;
    const copyFilters = options.copyFilters !== false;
    const copySorts = options.copySorts !== false;
    const copyGroups = options.copyGroups !== false;
    const copyColorRules = options.copyColorRules !== false;
    const copyMeta = options.copyMeta !== false;

    if (copyMeta) {
      await this.db
        .meta('views')
        .where({ id: targetViewId })
        .update({
          row_height: src.view.row_height,
          expanded_record_mode: src.view.expanded_record_mode,
          meta_json: { ...(tgt.view.meta_json || {}), ...(src.view.meta_json || {}) },
          updated_at: new Date(),
        });
    }

    if (copyFields) {
      const srcFields = await this.db.meta('view_fields').where({ view_id: sourceViewId });
      await this.db.meta('view_fields').where({ view_id: targetViewId }).del();
      for (const vf of srcFields) {
        await this.db.meta('view_fields').insert({
          id: generateShortId('vf'),
          view_id: targetViewId,
          field_id: vf.field_id,
          show: vf.show,
          width: vf.width,
          is_frozen: vf.is_frozen,
          order_index: vf.order_index,
          aggregation: vf.aggregation,
          form_meta_json: vf.form_meta_json || {},
        });
      }
    }

    if (copyFilters) {
      const srcFilters = await this.db
        .meta('view_filters')
        .where({ view_id: sourceViewId })
        .orderBy('order_index', 'asc');
      await this.db.meta('view_filters').where({ view_id: targetViewId }).del();
      const idMap = new Map<string, string>();
      // First insert top-level groups/rules, then children
      const roots = srcFilters.filter((f: any) => !f.parent_group_id);
      const children = srcFilters.filter((f: any) => Boolean(f.parent_group_id));
      for (const f of [...roots, ...children]) {
        const newId = generateShortId('flt');
        idMap.set(f.id, newId);
        await this.db.meta('view_filters').insert({
          id: newId,
          view_id: targetViewId,
          parent_group_id: f.parent_group_id ? idMap.get(f.parent_group_id) || null : null,
          logical_op: f.logical_op,
          is_group: f.is_group,
          field_id: f.field_id,
          comparison_op: f.comparison_op,
          value_json: f.value_json !== null && f.value_json !== undefined ? JSON.stringify(f.value_json) : null,
          is_pinned: f.is_pinned,
          is_enabled: f.is_enabled,
          order_index: f.order_index,
        });
      }
    }

    if (copySorts) {
      const srcSorts = await this.db.meta('view_sorts').where({ view_id: sourceViewId });
      await this.db.meta('view_sorts').where({ view_id: targetViewId }).del();
      for (const s of srcSorts) {
        await this.db.meta('view_sorts').insert({
          id: generateShortId('srt'),
          view_id: targetViewId,
          field_id: s.field_id,
          direction: s.direction,
          order_index: s.order_index,
        });
      }
    }

    if (copyGroups) {
      const srcGroups = await this.db.meta('view_groups').where({ view_id: sourceViewId });
      await this.db.meta('view_groups').where({ view_id: targetViewId }).del();
      for (const g of srcGroups) {
        await this.db.meta('view_groups').insert({
          id: generateShortId('grp'),
          view_id: targetViewId,
          field_id: g.field_id,
          direction: g.direction,
          is_enabled: g.is_enabled,
          order_index: g.order_index,
        });
      }
    }

    if (copyColorRules) {
      const srcRules = await this.db.meta('view_color_rules').where({ view_id: sourceViewId });
      await this.db.meta('view_color_rules').where({ view_id: targetViewId }).del();
      for (const r of srcRules) {
        await this.db.meta('view_color_rules').insert({
          id: generateShortId('clr'),
          view_id: targetViewId,
          scope: r.scope,
          target_field_id: r.target_field_id,
          color_hex: r.color_hex,
          condition_json: r.condition_json || {},
          order_index: r.order_index,
        });
      }
    }

    return this.getViewConfig(targetViewId, userId);
  }

  async duplicateView(sourceViewId: string, userId: string, title?: string) {
    const { view } = await this.getViewAuthorized(sourceViewId, userId, false);
    const created = await this.createView(view.table_id, userId, {
      title: title?.trim() || `${view.title} (Copy)`,
      type: view.type,
      folder_id: view.folder_id,
      lock_type: view.lock_type === 'personal' ? 'personal' : 'collaborative',
      row_height: view.row_height,
      meta_json: view.meta_json || {},
    });
    await this.copyViewConfig(sourceViewId, created.id, userId);
    return created;
  }

  // ---- VIEW FOLDERS (M3.5) ----
  async listViewFolders(tableId: string, userId: string) {
    await this.getTableAuthorized(tableId, userId);
    return this.db
      .meta('view_folders')
      .where({ table_id: tableId })
      .orderBy('order_index', 'asc')
      .orderBy('created_at', 'asc');
  }

  async createViewFolder(tableId: string, userId: string, title: string) {
    const table = await this.getTableAuthorized(tableId, userId);
    if (!title?.trim()) throw new BadRequestException('Folder title is required');
    const maxRow = await this.db
      .meta('view_folders')
      .where({ table_id: tableId })
      .max<{ max: number | null }>('order_index as max')
      .first();

    const [created] = await this.db
      .meta('view_folders')
      .insert({
        id: generateShortId('vfld'),
        table_id: tableId,
        title: title.trim(),
        order_index: Number(maxRow?.max || 0) + 1,
      })
      .returning('*');

    this.realtime.emitSchemaEvent(table.base_id, { kind: 'view_folder_created', folder: created });
    return created;
  }

  async updateViewFolder(
    folderId: string,
    userId: string,
    dto: { title?: string; order_index?: number; is_collapsed?: boolean },
  ) {
    const existing = await this.db.meta('view_folders').where({ id: folderId }).first();
    if (!existing) throw new NotFoundException('View folder not found');
    await this.getTableAuthorized(existing.table_id, userId);

    const patch: Record<string, any> = {};
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.order_index !== undefined) patch.order_index = dto.order_index;
    if (dto.is_collapsed !== undefined) patch.is_collapsed = Boolean(dto.is_collapsed);

    const [updated] = await this.db
      .meta('view_folders')
      .where({ id: folderId })
      .update(patch)
      .returning('*');
    return updated;
  }

  async deleteViewFolder(folderId: string, userId: string) {
    const existing = await this.db.meta('view_folders').where({ id: folderId }).first();
    if (!existing) throw new NotFoundException('View folder not found');
    await this.getTableAuthorized(existing.table_id, userId);
    await this.db.meta('views').where({ folder_id: folderId }).update({ folder_id: null });
    await this.db.meta('view_folders').where({ id: folderId }).del();
    return { deleted: true, id: folderId };
  }

  async updateViewField(
    viewId: string,
    fieldId: string,
    userId: string,
    dto: {
      show?: boolean;
      width?: number;
      is_frozen?: boolean;
      order_index?: number;
      aggregation?: string;
      form_meta_json?: Record<string, any>;
    },
  ) {
    await this.getViewAuthorized(viewId, userId, true);
    const existing = await this.db
      .meta('view_fields')
      .where({ view_id: viewId, field_id: fieldId })
      .first();

    if (!existing) {
      const [created] = await this.db
        .meta('view_fields')
        .insert({
          id: generateShortId('vf'),
          view_id: viewId,
          field_id: fieldId,
          show: dto.show ?? true,
          width: dto.width ?? 180,
          is_frozen: dto.is_frozen ?? false,
          order_index: dto.order_index ?? 999,
          aggregation: dto.aggregation ?? 'none',
          form_meta_json: dto.form_meta_json ?? {},
        })
        .returning('*');
      return created;
    }

    const patch: Record<string, any> = {};
    if (dto.show !== undefined) patch.show = dto.show;
    if (dto.width !== undefined) patch.width = Math.max(70, Math.min(800, Number(dto.width)));
    if (dto.is_frozen !== undefined) patch.is_frozen = dto.is_frozen;
    if (dto.order_index !== undefined) patch.order_index = dto.order_index;
    if (dto.aggregation !== undefined) patch.aggregation = dto.aggregation;
    if (dto.form_meta_json !== undefined) patch.form_meta_json = dto.form_meta_json;

    const [updated] = await this.db
      .meta('view_fields')
      .where({ id: existing.id })
      .update(patch)
      .returning('*');
    return updated;
  }

  // ---- FILTERS (including nested Filter Groups) ----
  async createFilter(viewId: string, userId: string, dto: Record<string, any>) {
    await this.getViewAuthorized(viewId, userId, true);
    const maxRow = await this.db
      .meta('view_filters')
      .where({ view_id: viewId })
      .max<{ max: number | null }>('order_index as max')
      .first();

    const [created] = await this.db
      .meta('view_filters')
      .insert({
        id: generateShortId('flt'),
        view_id: viewId,
        parent_group_id: dto.parent_group_id ?? null,
        logical_op: dto.logical_op || 'and',
        is_group: Boolean(dto.is_group),
        field_id: dto.field_id ?? null,
        comparison_op: dto.comparison_op ?? 'eq',
        value_json: dto.value_json !== undefined ? JSON.stringify(dto.value_json) : null,
        is_pinned: Boolean(dto.is_pinned),
        is_enabled: dto.is_enabled ?? true,
        order_index: Number(maxRow?.max || 0) + 1,
      })
      .returning('*');
    return created;
  }

  async updateFilter(filterId: string, userId: string, dto: Record<string, any>) {
    const existing = await this.db.meta('view_filters').where({ id: filterId }).first();
    if (!existing) throw new NotFoundException('Filter not found');
    await this.getViewAuthorized(existing.view_id, userId, true);

    const patch: Record<string, any> = {};
    for (const k of ['logical_op', 'field_id', 'comparison_op', 'is_pinned', 'is_enabled', 'parent_group_id', 'order_index']) {
      if (dto[k] !== undefined) patch[k] = dto[k];
    }
    if (dto.value_json !== undefined) {
      patch.value_json = JSON.stringify(dto.value_json);
    }

    const [updated] = await this.db
      .meta('view_filters')
      .where({ id: filterId })
      .update(patch)
      .returning('*');
    return updated;
  }

  async deleteFilter(filterId: string, userId: string) {
    const existing = await this.db.meta('view_filters').where({ id: filterId }).first();
    if (!existing) throw new NotFoundException('Filter not found');
    await this.getViewAuthorized(existing.view_id, userId, true);
    await this.db.meta('view_filters').where({ id: filterId }).del();
    return { deleted: true, id: filterId };
  }

  // ---- SORTS ----
  async createSort(viewId: string, userId: string, dto: { field_id: string; direction?: 'asc' | 'desc' }) {
    await this.getViewAuthorized(viewId, userId, true);
    const maxRow = await this.db
      .meta('view_sorts')
      .where({ view_id: viewId })
      .max<{ max: number | null }>('order_index as max')
      .first();
    const [created] = await this.db
      .meta('view_sorts')
      .insert({
        id: generateShortId('srt'),
        view_id: viewId,
        field_id: dto.field_id,
        direction: dto.direction === 'desc' ? 'desc' : 'asc',
        order_index: Number(maxRow?.max || 0) + 1,
      })
      .returning('*');
    return created;
  }

  async updateSort(sortId: string, userId: string, dto: { field_id?: string; direction?: 'asc' | 'desc'; order_index?: number }) {
    const existing = await this.db.meta('view_sorts').where({ id: sortId }).first();
    if (!existing) throw new NotFoundException('Sort not found');
    await this.getViewAuthorized(existing.view_id, userId, true);
    const patch: Record<string, any> = {};
    if (dto.field_id !== undefined) patch.field_id = dto.field_id;
    if (dto.direction !== undefined) patch.direction = dto.direction === 'desc' ? 'desc' : 'asc';
    if (dto.order_index !== undefined) patch.order_index = dto.order_index;
    const [updated] = await this.db.meta('view_sorts').where({ id: sortId }).update(patch).returning('*');
    return updated;
  }

  async deleteSort(sortId: string, userId: string) {
    const existing = await this.db.meta('view_sorts').where({ id: sortId }).first();
    if (!existing) throw new NotFoundException('Sort not found');
    await this.getViewAuthorized(existing.view_id, userId, true);
    await this.db.meta('view_sorts').where({ id: sortId }).del();
    return { deleted: true, id: sortId };
  }

  // ---- GROUPS (1–5 Levels + Group Toggle checkbox) ----
  async createGroup(
    viewId: string,
    userId: string,
    dto: { field_id: string; direction?: 'asc' | 'desc'; is_enabled?: boolean },
  ) {
    await this.getViewAuthorized(viewId, userId, true);
    const existing = await this.db.meta('view_groups').where({ view_id: viewId });
    if (existing.length >= 5) {
      throw new BadRequestException('Maximum 5 nested group levels supported per view');
    }
    const maxOrder = existing.reduce((m: number, g: any) => Math.max(m, Number(g.order_index || 0)), 0);
    const [created] = await this.db
      .meta('view_groups')
      .insert({
        id: generateShortId('grp'),
        view_id: viewId,
        field_id: dto.field_id,
        direction: dto.direction === 'desc' ? 'desc' : 'asc',
        is_enabled: dto.is_enabled ?? true,
        order_index: maxOrder + 1,
      })
      .returning('*');
    return created;
  }

  async updateGroup(
    groupId: string,
    userId: string,
    dto: { field_id?: string; direction?: 'asc' | 'desc'; is_enabled?: boolean; order_index?: number },
  ) {
    const existing = await this.db.meta('view_groups').where({ id: groupId }).first();
    if (!existing) throw new NotFoundException('Group rule not found');
    await this.getViewAuthorized(existing.view_id, userId, true);
    const patch: Record<string, any> = {};
    if (dto.field_id !== undefined) patch.field_id = dto.field_id;
    if (dto.direction !== undefined) patch.direction = dto.direction === 'desc' ? 'desc' : 'asc';
    if (dto.is_enabled !== undefined) patch.is_enabled = dto.is_enabled;
    if (dto.order_index !== undefined) patch.order_index = dto.order_index;
    const [updated] = await this.db.meta('view_groups').where({ id: groupId }).update(patch).returning('*');
    return updated;
  }

  async deleteGroup(groupId: string, userId: string) {
    const existing = await this.db.meta('view_groups').where({ id: groupId }).first();
    if (!existing) throw new NotFoundException('Group rule not found');
    await this.getViewAuthorized(existing.view_id, userId, true);
    await this.db.meta('view_groups').where({ id: groupId }).del();
    return { deleted: true, id: groupId };
  }

  // ---- COLOR RULES (Row & Cell Colouring unlocked) ----
  async createColorRule(viewId: string, userId: string, dto: Record<string, any>) {
    await this.getViewAuthorized(viewId, userId, true);
    const maxRow = await this.db
      .meta('view_color_rules')
      .where({ view_id: viewId })
      .max<{ max: number | null }>('order_index as max')
      .first();
    const rawCond = dto.condition_json && Object.keys(dto.condition_json).length > 0
      ? { ...dto.condition_json }
      : dto.field_id
        ? {
            field_id: dto.field_id,
            comparison_op: dto.comparison_op || 'eq',
            value: dto.value !== undefined ? dto.value : dto.value_json,
          }
        : {};
    if (rawCond.value === undefined && rawCond.value_json !== undefined) {
      rawCond.value = rawCond.value_json;
    }
    const scope = (dto.scope || dto.mode) === 'cell' ? 'cell' : 'row';
    const [created] = await this.db
      .meta('view_color_rules')
      .insert({
        id: generateShortId('clr'),
        view_id: viewId,
        scope,
        target_field_id: dto.target_field_id ?? null,
        color_hex: dto.color_hex || dto.bg_color || 'rgb(215,242,255)',
        condition_json: rawCond,
        order_index: Number(maxRow?.max || 0) + 1,
      })
      .returning('*');
    return created;
  }

  async updateColorRule(ruleId: string, userId: string, dto: Record<string, any>) {
    const existing = await this.db.meta('view_color_rules').where({ id: ruleId }).first();
    if (!existing) throw new NotFoundException('Color rule not found');
    await this.getViewAuthorized(existing.view_id, userId, true);
    const patch: Record<string, any> = {};
    if (dto.scope !== undefined || dto.mode !== undefined) {
      patch.scope = (dto.scope ?? dto.mode) === 'cell' ? 'cell' : 'row';
    }
    if (dto.target_field_id !== undefined) patch.target_field_id = dto.target_field_id;
    if (dto.color_hex !== undefined || dto.bg_color !== undefined) {
      patch.color_hex = dto.color_hex ?? dto.bg_color;
    }
    if (dto.condition_json !== undefined) {
      const c = { ...dto.condition_json };
      if (c.value === undefined && c.value_json !== undefined) c.value = c.value_json;
      patch.condition_json = c;
    } else if (dto.field_id !== undefined) {
      patch.condition_json = {
        field_id: dto.field_id,
        comparison_op: dto.comparison_op || 'eq',
        value: dto.value !== undefined ? dto.value : dto.value_json,
      };
    }
    if (dto.order_index !== undefined) patch.order_index = dto.order_index;
    const [updated] = await this.db.meta('view_color_rules').where({ id: ruleId }).update(patch).returning('*');
    return updated;
  }

  async deleteColorRule(ruleId: string, userId: string) {
    const existing = await this.db.meta('view_color_rules').where({ id: ruleId }).first();
    if (!existing) throw new NotFoundException('Color rule not found');
    await this.getViewAuthorized(existing.view_id, userId, true);
    await this.db.meta('view_color_rules').where({ id: ruleId }).del();
    return { deleted: true, id: ruleId };
  }
}
