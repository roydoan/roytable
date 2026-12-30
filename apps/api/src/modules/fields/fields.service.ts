import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  FIELD_TYPE_MAP,
  generateShortId,
  SELECT_PALETTE,
  UITypes,
  type RelationType,
} from '@nc/shared';
import { validateFormula } from '@nc/formula-engine';
import { DatabaseService } from '../../database/database.service';
import { BasesService } from '../bases/bases.service';
import { DdlService } from '../datasources/ddl.service';
import { RelationsService } from '../relations/relations.service';
import { BulkUpdateFieldsDto, CreateFieldDto, UpdateFieldDto } from './dto/field.dto';

@Injectable()
export class FieldsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly basesService: BasesService,
    private readonly ddl: DdlService,
    private readonly relationsService: RelationsService,
  ) {}

  private async getTableAuthorized(tableId: string, userId: string) {
    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    await this.basesService.getById(table.base_id, userId);
    return table;
  }

  async listByTable(tableId: string, userId: string) {
    await this.getTableAuthorized(tableId, userId);
    return this.db
      .meta('fields')
      .where({ table_id: tableId })
      .orderBy('order_index', 'asc')
      .orderBy('created_at', 'asc');
  }

  private normalizeSelectOptions(uidt: UITypes, options: Record<string, any>) {
    if (uidt !== UITypes.SingleSelect && uidt !== UITypes.MultiSelect) {
      return options;
    }
    const rawOpts = Array.isArray(options.options) ? options.options : [];
    const normalized = rawOpts.map((opt: any, idx: number) => {
      const swatch = SELECT_PALETTE[idx % SELECT_PALETTE.length];
      if (typeof opt === 'string') {
        return {
          id: generateShortId('fld', 6),
          title: opt,
          color: swatch.bg,
          textColor: swatch.text,
        };
      }
      return {
        id: opt.id || generateShortId('fld', 6),
        title: String(opt.title ?? ''),
        color: opt.color || swatch.bg,
        textColor: opt.textColor || swatch.text,
      };
    });
    return {
      colorCode: options.colorCode ?? true,
      ...options,
      options: normalized,
    };
  }

  async create(tableId: string, userId: string, dto: CreateFieldDto) {
    const table = await this.getTableAuthorized(tableId, userId);
    const def = FIELD_TYPE_MAP[dto.uidt];
    if (!def) {
      throw new BadRequestException(`Unsupported field type (uidt): ${dto.uidt}`);
    }

    // LinkToAnotherRecord delegates directly to RelationsService when targetTableId is supplied
    if (dto.uidt === UITypes.LinkToAnotherRecord) {
      const targetTableId = dto.options_json?.targetTableId;
      const relationType = (dto.options_json?.relationType || 'bt') as RelationType;
      if (!targetTableId) {
        throw new BadRequestException(
          'LinkToAnotherRecord requires options_json.targetTableId and options_json.relationType',
        );
      }
      const res = await this.relationsService.createRelation(table.base_id, userId, {
        source_table_id: tableId,
        target_table_id: targetTableId,
        relation_type: relationType,
        source_field_title: dto.title,
        target_field_title: dto.options_json?.targetFieldTitle,
        on_delete: dto.options_json?.onDelete,
        limit_view_id: dto.options_json?.limitViewId,
        limit_filter_json: dto.options_json?.limitFilter,
      });
      return res.sourceField;
    }

    // Validate Formula syntax if Formula field
    const options = this.normalizeSelectOptions(dto.uidt, { ...(dto.options_json || {}) });
    if (dto.uidt === UITypes.Formula && options.formula) {
      const existingFields = await this.db.meta('fields').where({ table_id: tableId });
      const fieldNames = existingFields.map((f: any) => f.title);
      const check = validateFormula(String(options.formula), fieldNames);
      if (!check.valid) {
        throw new BadRequestException(`Invalid formula: ${check.error}`);
      }
    }

    const fieldId = generateShortId('fld');
    let colName = this.ddl.sanitizeIdentifier(dto.title, 'col');
    const colExists = await this.db
      .meta('fields')
      .where({ table_id: tableId, column_name: colName })
      .first();
    if (colExists) {
      colName = `${colName}_${fieldId.slice(-4)}`.slice(0, 56);
    }

    const dt = await this.ddl.addPhysicalColumn(table.base_id, table.table_name, colName, dto.uidt, {
      isUnique: Boolean(dto.is_unique),
      defaultValue: dto.default_value_json,
    });

    const maxOrder = await this.db
      .meta('fields')
      .where({ table_id: tableId })
      .max<{ max: number | null }>('order_index as max')
      .first();

    if (dto.is_display_value) {
      await this.db.meta('fields').where({ table_id: tableId }).update({ is_display_value: false });
    }

    const [created] = await this.db
      .meta('fields')
      .insert({
        id: fieldId,
        table_id: tableId,
        column_name: colName,
        title: dto.title.trim(),
        description: dto.description ?? null,
        uidt: dto.uidt,
        dt,
        is_pk: false,
        is_display_value: Boolean(dto.is_display_value),
        is_unique: Boolean(dto.is_unique),
        is_computed: Boolean(def.isComputed),
        is_system: Boolean(def.isSystem),
        default_value_json: dto.default_value_json ?? null,
        options_json: options,
        order_index: Number(maxOrder?.max || 0) + 1,
      })
      .returning('*');

    if (dto.is_display_value) {
      await this.db.meta('tables').where({ id: tableId }).update({ display_field_id: fieldId });
    }

    // Add field to all existing views on this table
    const views = await this.db.meta('views').where({ table_id: tableId });
    for (const vw of views) {
      await this.db.meta('view_fields').insert({
        id: generateShortId('vf'),
        view_id: vw.id,
        field_id: fieldId,
        show: true,
        width: 180,
        is_frozen: false,
        order_index: created.order_index,
        aggregation: 'none',
        form_meta_json: {},
      });
    }

    return created;
  }

  async update(fieldId: string, userId: string, dto: UpdateFieldDto) {
    const field = await this.db.meta('fields').where({ id: fieldId }).first();
    if (!field) throw new NotFoundException('Field not found');
    const table = await this.getTableAuthorized(field.table_id, userId);

    const nextUnique = dto.is_unique !== undefined ? dto.is_unique : Boolean(field.is_unique);
    if (nextUnique !== Boolean(field.is_unique)) {
      await this.ddl.alterPhysicalColumn(
        table.base_id,
        table.table_name,
        field.column_name,
        field.column_name,
        field.uidt,
        nextUnique,
        Boolean(field.is_unique),
      );
    }

    const patch: Record<string, any> = { updated_at: new Date() };
    const isPrimaryField =
      Boolean(field.is_display_value) || table.display_field_id === field.id;
    const PRIMARY_FIELD_ALLOWED_UIDTS = new Set<UITypes>([
      UITypes.SingleLineText,
      UITypes.LongText,
      UITypes.Date,
      UITypes.DateTime,
      UITypes.PhoneNumber,
      UITypes.Email,
      UITypes.URL,
      UITypes.Number,
      UITypes.Decimal,
      UITypes.Currency,
      UITypes.Percent,
      UITypes.Duration,
      UITypes.Formula,
      UITypes.AutoNumber,
      UITypes.Barcode,
    ]);
    const effectiveUidt = (dto.uidt && FIELD_TYPE_MAP[dto.uidt] ? dto.uidt : field.uidt) as UITypes;
    if (dto.uidt && dto.uidt !== field.uidt) {
      if (!FIELD_TYPE_MAP[dto.uidt]) {
        throw new BadRequestException(`Unsupported field type (uidt): ${dto.uidt}`);
      }
      if (isPrimaryField && !PRIMARY_FIELD_ALLOWED_UIDTS.has(dto.uidt as UITypes)) {
        throw new BadRequestException(
          `Primary field cannot be changed to "${dto.uidt}". Allowed primary field types: ${Array.from(PRIMARY_FIELD_ALLOWED_UIDTS).join(', ')}.`,
        );
      }
      const wasVirtual = this.ddl.isVirtualUidt(field.uidt);
      const nextVirtual = this.ddl.isVirtualUidt(dto.uidt);
      if (wasVirtual !== nextVirtual) {
        throw new BadRequestException(
          'Cannot convert between virtual computed fields and stored fields',
        );
      }
      if (!nextVirtual) {
        const nextDt = await this.ddl.convertPhysicalColumnType(
          table.base_id,
          table.table_name,
          field.column_name,
          field.uidt as UITypes,
          dto.uidt as UITypes,
        );
        patch.dt = nextDt;
      }
      patch.uidt = dto.uidt;
    } else if (field.uidt === UITypes.Attachment && field.dt !== 'jsonb') {
      const nextDt = await this.ddl.convertPhysicalColumnType(
        table.base_id,
        table.table_name,
        field.column_name,
        field.uidt as UITypes,
        UITypes.Attachment,
      );
      patch.dt = nextDt;
    }

    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.is_unique !== undefined) patch.is_unique = dto.is_unique;
    if (dto.default_value_json !== undefined) patch.default_value_json = dto.default_value_json;
    if (dto.order_index !== undefined) patch.order_index = dto.order_index;

    if (dto.options_json !== undefined) {
      const merged = this.normalizeSelectOptions(effectiveUidt, {
        ...(field.options_json || {}),
        ...dto.options_json,
      });
      if (effectiveUidt === UITypes.Formula && merged.formula) {
        const siblings = await this.db.meta('fields').where({ table_id: field.table_id });
        const check = validateFormula(
          String(merged.formula),
          siblings.map((f: any) => f.title),
        );
        if (!check.valid) {
          throw new BadRequestException(`Invalid formula: ${check.error}`);
        }
      }
      patch.options_json = merged;
    }

    if (dto.is_display_value) {
      await this.db
        .meta('fields')
        .where({ table_id: field.table_id })
        .update({ is_display_value: false });
      patch.is_display_value = true;
      await this.db
        .meta('tables')
        .where({ id: field.table_id })
        .update({ display_field_id: fieldId });
    }

    const [updated] = await this.db
      .meta('fields')
      .where({ id: fieldId })
      .update(patch)
      .returning('*');

    return updated;
  }

  async bulkUpdate(tableId: string, userId: string, dto: BulkUpdateFieldsDto) {
    await this.getTableAuthorized(tableId, userId);

    for (let i = 0; i < dto.fields.length; i++) {
      const item = dto.fields[i];
      const patch: Record<string, any> = { updated_at: new Date() };
      if (item.title !== undefined) patch.title = item.title.trim();
      if (item.order_index !== undefined) patch.order_index = item.order_index;
      else patch.order_index = i + 1;

      await this.db.meta('fields').where({ id: item.id, table_id: tableId }).update(patch);

      if (dto.viewId && item.show !== undefined) {
        await this.db
          .meta('view_fields')
          .where({ view_id: dto.viewId, field_id: item.id })
          .update({ show: item.show, order_index: patch.order_index });
      }
    }

    return this.listByTable(tableId, userId);
  }

  async remove(fieldId: string, userId: string) {
    const field = await this.db.meta('fields').where({ id: fieldId }).first();
    if (!field) throw new NotFoundException('Field not found');
    const table = await this.getTableAuthorized(field.table_id, userId);

    if (field.uidt === UITypes.LinkToAnotherRecord && field.options_json?.relationId) {
      return this.relationsService.deleteRelation(field.options_json.relationId, userId);
    }

    if (!this.ddl.isVirtualUidt(field.uidt)) {
      await this.ddl.dropPhysicalColumn(table.base_id, table.table_name, field.column_name);
    }

    await this.db.meta('fields').where({ id: fieldId }).del();
    return { deleted: true, id: fieldId };
  }

  async validateFormulaForTable(tableId: string, userId: string, expression: string) {
    await this.getTableAuthorized(tableId, userId);
    const fields = await this.db.meta('fields').where({ table_id: tableId });
    return validateFormula(
      expression,
      fields.map((f: any) => f.title),
    );
  }

  async getTableFieldDependencies(tableId: string, userId: string) {
    const table = await this.getTableAuthorized(tableId, userId);
    const fields = await this.db
      .meta('fields')
      .where({ table_id: tableId })
      .orderBy('order_index', 'asc');
    const views = await this.db.meta('views').where({ table_id: tableId });
    const viewIds = views.map((v: any) => v.id);

    const [filters, sorts, groups, colorRules, depCfg, workflows] = await Promise.all([
      viewIds.length ? this.db.meta('view_filters').whereIn('view_id', viewIds) : [],
      viewIds.length ? this.db.meta('view_sorts').whereIn('view_id', viewIds) : [],
      viewIds.length ? this.db.meta('view_groups').whereIn('view_id', viewIds) : [],
      viewIds.length ? this.db.meta('view_color_rules').whereIn('view_id', viewIds) : [],
      this.db.meta('table_date_dependencies').where({ table_id: tableId }).first(),
      this.db.meta('workflows').where({ base_id: table.base_id }).catch(() => []),
    ]);

    const viewsById = new Map<string, any>(views.map((v: any) => [v.id, v]));
    const result: Record<
      string,
      {
        total: number;
        views: Array<{ id: string; title: string; type: string; reasons: string[] }>;
        fields: Array<{ id: string; title: string; uidt: string }>;
        configurations: Array<{ id: string; title: string }>;
        automations: Array<{ id: string; title: string }>;
      }
    > = {};

    for (const f of fields) {
      const viewReasonMap = new Map<string, Set<string>>();
      const addViewRef = (vid: string, reason: string) => {
        if (!viewsById.has(vid)) return;
        if (!viewReasonMap.has(vid)) viewReasonMap.set(vid, new Set());
        viewReasonMap.get(vid)!.add(reason);
      };

      for (const flt of filters) {
        if (flt.field_id === f.id) addViewRef(flt.view_id, 'filter');
      }
      for (const srt of sorts) {
        if (srt.field_id === f.id) addViewRef(srt.view_id, 'sort');
      }
      for (const grp of groups) {
        if (grp.field_id === f.id) addViewRef(grp.view_id, 'group');
      }
      for (const cr of colorRules) {
        if (cr.field_id === f.id) addViewRef(cr.view_id, 'color');
      }

      for (const vw of views) {
        const metaStr = JSON.stringify(vw.meta_json || {});
        if (metaStr.includes(f.id)) {
          addViewRef(vw.id, 'config');
        }
      }

      const depFields: Array<{ id: string; title: string; uidt: string }> = [];
      for (const other of fields) {
        if (other.id === f.id) continue;
        const optStr = JSON.stringify(other.options_json || {});
        const formula: string = other.options_json?.formula || '';
        if (
          (other.uidt === UITypes.Formula && formula.includes(`{${f.title}}`)) ||
          optStr.includes(f.id)
        ) {
          depFields.push({ id: other.id, title: other.title, uidt: other.uidt });
        }
      }

      const depConfigs: Array<{ id: string; title: string }> = [];
      if (depCfg && depCfg.is_enabled) {
        if (
          depCfg.start_date_field_id === f.id ||
          depCfg.end_date_field_id === f.id ||
          depCfg.duration_field_id === f.id ||
          depCfg.predecessor_field_id === f.id ||
          depCfg.milestone_field_id === f.id
        ) {
          depConfigs.push({ id: depCfg.id || 'date-deps', title: 'Date dependencies' });
        }
      }

      const depAutomations: Array<{ id: string; title: string }> = [];
      for (const wf of workflows || []) {
        const wfStr = JSON.stringify(wf);
        if (wfStr.includes(f.id) || wfStr.includes(`"${f.title}"`)) {
          depAutomations.push({ id: wf.id, title: wf.title || wf.name || 'Automation' });
        }
      }

      const depViews = Array.from(viewReasonMap.entries()).map(([vid, reasons]) => {
        const vw = viewsById.get(vid);
        return { id: vw.id, title: vw.title, type: vw.type, reasons: Array.from(reasons) };
      });

      result[f.id] = {
        total: depViews.length + depFields.length + depConfigs.length + depAutomations.length,
        views: depViews,
        fields: depFields,
        configurations: depConfigs,
        automations: depAutomations,
      };
    }

    return result;
  }
}
