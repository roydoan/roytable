import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import type { Knex } from 'knex';
import {
  AIRTABLE_40_COLORS,
  generateShortId,
  isConditionValueComplete,
  parseIsoDate,
  resolveConditionDateUtc,
  UITypes,
  type FilterComparisonOp,
  type PaginatedRecordsResponse,
  type RecordDto,
  type RevisionChangeItem,
  type RollupAggregate,
  type ViewColorConfig,
} from '@nc/shared';
import { evaluateFormula, evaluateLookup, evaluateRollup } from '@nc/formula-engine';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { BasesService } from '../bases/bases.service';
import { CollaborationService } from '../collaboration/collaboration.service';
import { DdlService } from '../datasources/ddl.service';
import { ExternalDbService } from '../external-db/external-db.service';
import { RelationsService } from '../relations/relations.service';
import { AuditService } from '../security/audit.service';
import {
  SecurityService,
  type BaseAccessContext,
  type RlsUserContext,
} from '../security/security.service';

interface TableContext {
  table: any;
  fields: any[];
  visibleFields: any[];
  hiddenFieldIds: Set<string>;
  readOnlyFieldIds: Set<string>;
  schema: string | null;
  isExternal: boolean;
  pkColumn: string;
  client: Knex;
  accessCtx: BaseAccessContext;
  rlsUserCtx: RlsUserContext;
}

@Injectable()
export class RecordsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly basesService: BasesService,
    private readonly ddl: DdlService,
    private readonly relationsService: RelationsService,
    private readonly collaboration: CollaborationService,
    private readonly realtime: RealtimeGateway,
    private readonly security: SecurityService,
    private readonly audit: AuditService,
    private readonly externalDb: ExternalDbService,
    private readonly moduleRef: ModuleRef,
  ) {}

  private dispatchAutomation(params: {
    baseId: string;
    tableId: string;
    webhookEvent: 'after.insert' | 'after.update' | 'after.delete';
    workflowTrigger: 'record.created' | 'record.updated' | 'record.deleted';
    record: Record<string, any>;
    previousRecord?: Record<string, any> | null;
    changedFieldIds?: string[];
  }): void {
    try {
      const whSvc = this.moduleRef.get<any>('WebhooksService', { strict: false });
      const wfSvc = this.moduleRef.get<any>('WorkflowsService', { strict: false });
      if (whSvc) {
        void whSvc.fireForRecordEvent({
          baseId: params.baseId,
          tableId: params.tableId,
          event: params.webhookEvent,
          record: params.record,
          previousRecord: params.previousRecord,
          changedFieldIds: params.changedFieldIds,
        });
      }
      if (wfSvc) {
        void wfSvc.fireTriggerEvent({
          baseId: params.baseId,
          tableId: params.tableId,
          triggerType: params.workflowTrigger,
          payload: {
            tableId: params.tableId,
            record: params.record,
            previousRecord: params.previousRecord ?? null,
          },
          changedFieldIds: params.changedFieldIds,
        });
      }
    } catch {
      // Automation module not loaded in isolated unit contexts
    }
  }

  private tableBuilder(ctx: TableContext): Knex.QueryBuilder {
    const q = ctx.schema
      ? ctx.client.withSchema(ctx.schema).table(ctx.table.table_name)
      : ctx.client.table(ctx.table.table_name);
    if (!ctx.isExternal) {
      q.whereNull('nc_deleted_at');
    }
    return q;
  }

  private stripHiddenFields(records: RecordDto[], hiddenFieldIds: Set<string>, fields: any[]): RecordDto[] {
    if (hiddenFieldIds.size === 0) return records;
    const hiddenTitles = new Set<string>(
      fields.filter((f) => hiddenFieldIds.has(f.id)).map((f) => f.title),
    );
    return records.map((rec) => {
      const next: RecordDto = { ...rec };
      for (const t of hiddenTitles) {
        delete next[t];
      }
      return next;
    });
  }

  private async loadTableContext(
    baseId: string,
    tableId: string,
    userOrId: AuthenticatedUser | string,
    action: 'view' | 'create' | 'edit' | 'delete' = 'view',
  ): Promise<TableContext> {
    const { ctx: accessCtx } = await this.security.assertTableAction(
      baseId,
      tableId,
      userOrId,
      action,
    );
    const table = await this.db
      .meta('tables')
      .where({ id: tableId, base_id: baseId })
      .first();
    if (!table) throw new NotFoundException('Table not found in this base');

    const fields = await this.db
      .meta('fields')
      .where({ table_id: tableId })
      .orderBy('order_index', 'asc');

    const { hiddenFieldIds, readOnlyFieldIds, visibleFields } =
      await this.security.getFieldAcl(accessCtx, fields);

    let isExternal = false;
    let client: Knex = this.db.knex;
    let schema: string | null = this.ddl.projectSchemaName(baseId);
    const pkColumn = table.pk_column_name || 'id';

    if (table.source_id) {
      const extConn = await this.externalDb.getExternalConnection(table.source_id);
      if (extConn) {
        isExternal = true;
        client = extConn.client;
        schema = table.external_schema ?? extConn.config.schema ?? null;
      }
    }

    const rlsUserCtx: RlsUserContext = {
      userId: accessCtx.user.id,
      email: accessCtx.user.email,
      displayName: accessCtx.user.display_name,
      teamIds: accessCtx.teamIds,
      teamNames: accessCtx.teamNames,
    };

    return {
      table,
      fields,
      visibleFields,
      hiddenFieldIds,
      readOnlyFieldIds,
      schema,
      isExternal,
      pkColumn,
      client,
      accessCtx,
      rlsUserCtx,
    };
  }

  private coerceAndValidateValue(field: any, rawValue: any): any {
    if (rawValue === undefined) return undefined;
    if (rawValue === null || rawValue === '') {
      if (field.uidt === UITypes.Checkbox) return false;
      if (field.uidt === UITypes.MultiSelect || field.uidt === UITypes.Attachment) {
        return JSON.stringify([]);
      }
      return null;
    }

    switch (field.uidt) {
      case UITypes.Number:
      case UITypes.Year:
      case UITypes.Rating: {
        const n = Number(rawValue);
        if (Number.isNaN(n)) {
          throw new BadRequestException(`Field "${field.title}" expects an integer value`);
        }
        return Math.trunc(n);
      }

      case UITypes.Decimal:
      case UITypes.Currency:
      case UITypes.Percent:
      case UITypes.Duration: {
        const n = Number(rawValue);
        if (Number.isNaN(n)) {
          throw new BadRequestException(`Field "${field.title}" expects a numeric value`);
        }
        return n;
      }

      case UITypes.Checkbox:
        if (typeof rawValue === 'boolean') return rawValue;
        return ['true', '1', 'yes', 'on'].includes(String(rawValue).toLowerCase());

      case UITypes.Email: {
        const s = String(rawValue).trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) {
          throw new BadRequestException(`Field "${field.title}" requires a valid email address`);
        }
        return s;
      }

      case UITypes.URL: {
        const s = String(rawValue).trim();
        try {
          new URL(s.startsWith('http://') || s.startsWith('https://') ? s : `https://${s}`);
        } catch {
          throw new BadRequestException(`Field "${field.title}" requires a valid URL`);
        }
        return s;
      }

      case UITypes.GeoData: {
        const s = String(rawValue).trim();
        if (!/^-?\d+(\.\d+)?\s*[;,]\s*-?\d+(\.\d+)?$/.test(s)) {
          throw new BadRequestException(
            `Field "${field.title}" expects GeoData "lat;lng" coordinates`,
          );
        }
        return s.replace(',', ';');
      }

      case UITypes.MultiSelect:
      case UITypes.Attachment: {
        const arr = Array.isArray(rawValue)
          ? rawValue
          : typeof rawValue === 'string'
            ? rawValue.startsWith('[')
              ? JSON.parse(rawValue)
              : rawValue
                  .split(',')
                  .map((v) => v.trim())
                  .filter(Boolean)
            : [rawValue];
        return JSON.stringify(arr);
      }

      case UITypes.JSON:
      case UITypes.Geometry: {
        if (typeof rawValue === 'string') {
          try {
            return JSON.stringify(JSON.parse(rawValue));
          } catch {
            throw new BadRequestException(`Field "${field.title}" requires valid JSON`);
          }
        }
        return JSON.stringify(rawValue);
      }

      case UITypes.UUID: {
        const s = String(rawValue).trim();
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
          throw new BadRequestException(`Field "${field.title}" expects a valid UUID`);
        }
        return s;
      }

      default:
        return String(rawValue);
    }
  }

  private extractWritePayload(
    input: Record<string, any>,
    fields: any[],
    isCreate: boolean,
  ): {
    sqlValues: Record<string, any>;
    pendingLinks: Array<{ field: any; targetIds: Array<number | string> }>;
  } {
    const sqlValues: Record<string, any> = {};
    const pendingLinks: Array<{ field: any; targetIds: Array<number | string> }> = [];

    for (const field of fields) {
      const hasByTitle = Object.prototype.hasOwnProperty.call(input, field.title);
      const hasByCol = Object.prototype.hasOwnProperty.call(input, field.column_name);
      const rawVal = hasByTitle ? input[field.title] : hasByCol ? input[field.column_name] : undefined;

      if (field.uidt === UITypes.LinkToAnotherRecord) {
        if (rawVal !== undefined && rawVal !== null) {
          const ids = Array.isArray(rawVal)
            ? rawVal.map((v) => (typeof v === 'object' ? v.id : v))
            : [typeof rawVal === 'object' ? rawVal.id : rawVal];
          pendingLinks.push({ field, targetIds: ids.filter((v) => v !== null && v !== undefined) });
        }
        continue;
      }

      if (
        this.ddl.isVirtualUidt(field.uidt) ||
        field.uidt === UITypes.AutoNumber ||
        field.is_system
      ) {
        continue;
      }

      if (rawVal !== undefined) {
        sqlValues[field.column_name] = this.coerceAndValidateValue(field, rawVal);
      } else if (
        isCreate &&
        field.default_value_json !== null &&
        field.default_value_json !== undefined
      ) {
        sqlValues[field.column_name] = this.coerceAndValidateValue(field, field.default_value_json);
      }
    }

    return { sqlValues, pendingLinks };
  }

  private async hydrateRows(
    baseId: string,
    table: any,
    fields: any[],
    rawRows: any[],
    depth = 0,
    maxDepth = 1,
    visited: Set<string> = new Set<string>(),
  ): Promise<RecordDto[]> {
    if (rawRows.length === 0) return [];
    const schema = this.ddl.projectSchemaName(baseId);

    const nextVisited = new Set<string>(visited);
    for (const r of rawRows) {
      nextVisited.add(`${table.id}:${r.id}`);
    }

    const linkFields = fields.filter((f) => f.uidt === UITypes.LinkToAnotherRecord);
    const linkedByFieldId = new Map<string, Map<number, any[]>>();

    if (depth < maxDepth && linkFields.length > 0) {
      const rowIds = rawRows.map((r) => Number(r.id));

      for (const lf of linkFields) {
        const opts = lf.options_json || {};
        if (!opts.relationId || !opts.targetTableId) continue;

        const rel = await this.db.meta('relations').where({ id: opts.relationId }).first();
        const targetTable = await this.db.meta('tables').where({ id: opts.targetTableId }).first();
        if (!rel || !targetTable) continue;

        const targetFields = await this.db
          .meta('fields')
          .where({ table_id: targetTable.id })
          .orderBy('order_index', 'asc');

        const mapForField = new Map<number, any[]>();
        const targetRawRowsMap = new Map<number, any>();
        const linkPairs: Array<{ srcId: number; tgtId: number }> = [];

        if (rel.relation_type === 'mm' && rel.junction_table_name) {
          const jRows = await this.db.knex
            .withSchema(schema)
            .table(rel.junction_table_name)
            .whereIn(opts.isSourceSide ? 'source_id' : 'target_id', rowIds);

          const tgtIds = new Set<number>();
          for (const jr of jRows) {
            const srcId = Number(opts.isSourceSide ? jr.source_id : jr.target_id);
            const tgtId = Number(opts.isSourceSide ? jr.target_id : jr.source_id);
            linkPairs.push({ srcId, tgtId });
            tgtIds.add(tgtId);
          }

          if (tgtIds.size > 0) {
            const tRows = await this.db.knex
              .withSchema(schema)
              .table(targetTable.table_name)
              .whereIn('id', Array.from(tgtIds))
              .whereNull('nc_deleted_at');
            tRows.forEach((tr: any) => targetRawRowsMap.set(Number(tr.id), tr));
          }
        } else if (
          (rel.relation_type === 'bt' && opts.isSourceSide) ||
          (rel.relation_type === 'oo' && opts.isSourceSide) ||
          (rel.relation_type === 'hm' && !opts.isSourceSide)
        ) {
          const fkCol = rel.fk_column_name;
          const tgtIds = new Set<number>();
          for (const rr of rawRows) {
            const fkVal = rr[fkCol];
            if (fkVal !== null && fkVal !== undefined) {
              linkPairs.push({ srcId: Number(rr.id), tgtId: Number(fkVal) });
              tgtIds.add(Number(fkVal));
            }
          }
          if (tgtIds.size > 0) {
            const tRows = await this.db.knex
              .withSchema(schema)
              .table(targetTable.table_name)
              .whereIn('id', Array.from(tgtIds))
              .whereNull('nc_deleted_at');
            tRows.forEach((tr: any) => targetRawRowsMap.set(Number(tr.id), tr));
          }
        } else {
          const fkCol = rel.fk_column_name;
          const tRows = await this.db.knex
            .withSchema(schema)
            .table(targetTable.table_name)
            .whereIn(fkCol, rowIds)
            .whereNull('nc_deleted_at');
          for (const tr of tRows) {
            targetRawRowsMap.set(Number(tr.id), tr);
            linkPairs.push({ srcId: Number(tr[fkCol]), tgtId: Number(tr.id) });
          }
        }

        const allTargets = Array.from(targetRawRowsMap.values());
        let hydratedTargets: any[];
        if (targetTable.id === table.id) {
          // Self-link (e.g. Parent Task -> Tasks): build shallow display objects without recursing
          const displayField =
            targetFields.find((tf: any) => tf.is_display_value) || targetFields[0];
          hydratedTargets = allTargets.map((tr: any) => ({
            id: Number(tr.id),
            ...(displayField ? { [displayField.title]: tr[displayField.column_name] ?? null } : {}),
          }));
        } else {
          const targetRawList = allTargets.filter(
            (tr: any) => !nextVisited.has(`${targetTable.id}:${tr.id}`),
          );
          hydratedTargets = await this.hydrateRows(
            baseId,
            targetTable,
            targetFields,
            targetRawList,
            depth + 1,
            maxDepth,
            nextVisited,
          );
        }
        const hydratedById = new Map<number, any>(
          hydratedTargets.map((ht) => [Number(ht.id), ht]),
        );

        for (const pair of linkPairs) {
          const targetObj = hydratedById.get(pair.tgtId);
          if (!targetObj) continue;
          const arr = mapForField.get(pair.srcId) || [];
          arr.push(targetObj);
          mapForField.set(pair.srcId, arr);
        }

        linkedByFieldId.set(lf.id, mapForField);
      }
    }

    const fieldById = new Map(fields.map((f) => [f.id, f]));

    return rawRows.map((raw) => {
      const pkCol = table.pk_column_name || 'id';
      const rawPk = raw[pkCol] ?? raw.id;
      const rec: RecordDto = {
        id: typeof rawPk === 'number' || /^\d+$/.test(String(rawPk ?? '')) ? Number(rawPk) : rawPk,
        nc_order: raw.nc_order,
        created_at: raw.created_at ? new Date(raw.created_at).toISOString() : undefined,
        updated_at: raw.updated_at ? new Date(raw.updated_at).toISOString() : undefined,
        created_by: raw.created_by ?? null,
        updated_by: raw.updated_by ?? null,
      };

      for (const f of fields) {
        if (f.uidt === UITypes.CreatedTime) {
          rec[f.title] = rec.created_at ?? null;
        } else if (f.uidt === UITypes.LastModifiedTime) {
          rec[f.title] = rec.updated_at ?? null;
        } else if (f.uidt === UITypes.CreatedBy) {
          rec[f.title] = rec.created_by ?? null;
        } else if (f.uidt === UITypes.LastModifiedBy) {
          rec[f.title] = rec.updated_by ?? null;
        } else if (f.uidt === UITypes.Button) {
          rec[f.title] = {
            label: f.options_json?.label || f.title,
            action: f.options_json?.onClick || 'open_url',
            style: f.options_json?.style || 'primary',
          };
        } else if (f.uidt === UITypes.LinkToAnotherRecord) {
          const linked = linkedByFieldId.get(f.id)?.get(Number(raw.id)) || [];
          const relType = f.options_json?.relationType;
          rec[f.title] = relType === 'bt' || relType === 'oo' ? (linked[0] ?? null) : linked;
        } else if (!this.ddl.isVirtualUidt(f.uidt)) {
          let val = raw[f.column_name];
          if (f.uidt === UITypes.Number || f.uidt === UITypes.AutoNumber) {
            val = val !== null && val !== undefined ? Number(val) : null;
          } else if (f.uidt === UITypes.Date && val instanceof Date) {
            const y = val.getFullYear();
            const m = String(val.getMonth() + 1).padStart(2, '0');
            const d = String(val.getDate()).padStart(2, '0');
            val = `${y}-${m}-${d}`;
          } else if (f.uidt === UITypes.Attachment || f.uidt === UITypes.MultiSelect) {
            if (typeof val === 'string') {
              const trimmed = val.trim();
              if (trimmed.startsWith('[')) {
                try {
                  const parsed = JSON.parse(trimmed);
                  val = Array.isArray(parsed) ? parsed : [];
                } catch {
                  val = [];
                }
              } else {
                val = [];
              }
            } else if (!Array.isArray(val)) {
              val = [];
            }
          }
          rec[f.title] = val ?? null;
        }
      }

      for (const f of fields) {
        if (f.uidt === UITypes.Lookup) {
          const opts = f.options_json || {};
          const linkField = fieldById.get(opts.linkFieldId);
          const linkedList = linkField
            ? linkedByFieldId.get(linkField.id)?.get(Number(raw.id)) || []
            : [];
          const lookupKey = opts.lookupFieldTitle || opts.lookupField || 'Title';
          rec[f.title] = evaluateLookup(linkedList, lookupKey, {
            conditions: opts.filter?.conditions || opts.conditions,
            logicalOp: opts.filter?.logicalOp || opts.logicalOp || 'and',
            sortField: opts.sortField,
            sortDirection: opts.sortDirection,
            limit: opts.limit ? Number(opts.limit) : undefined,
          });
        } else if (f.uidt === UITypes.Rollup) {
          const opts = f.options_json || {};
          const linkField = fieldById.get(opts.linkFieldId);
          const linkedList = linkField
            ? linkedByFieldId.get(linkField.id)?.get(Number(raw.id)) || []
            : [];
          const rollupKey = opts.rollupFieldTitle || opts.rollupField || 'id';
          const agg = (opts.aggregate || 'count') as RollupAggregate;
          rec[f.title] = evaluateRollup(linkedList, rollupKey, agg, {
            conditions: opts.filter?.conditions || opts.conditions,
            logicalOp: opts.filter?.logicalOp || opts.logicalOp || 'and',
            formulaExpression: opts.formula,
          });
        } else if (f.uidt === UITypes.Count) {
          const opts = f.options_json || {};
          const linkField = fieldById.get(opts.linkFieldId);
          const linkedList = linkField
            ? linkedByFieldId.get(linkField.id)?.get(Number(raw.id)) || []
            : [];
          rec[f.title] = evaluateRollup(linkedList, 'id', 'count', {
            conditions: opts.filter?.conditions || opts.conditions,
            logicalOp: opts.filter?.logicalOp || opts.logicalOp || 'and',
          });
        }
      }

      for (const f of fields) {
        if (f.uidt === UITypes.Formula) {
          const expr = f.options_json?.formula;
          if (!expr) {
            rec[f.title] = null;
          } else {
            try {
              rec[f.title] = evaluateFormula(String(expr), {
                record: rec,
                recordId: rec.id,
                createdTime: rec.created_at,
                lastModifiedTime: rec.updated_at,
              });
            } catch (err: any) {
              rec[f.title] = `#ERR: ${err?.message || 'Formula error'}`;
            }
          }
        }
      }

      return rec;
    });
  }

  // ---- FILTER / COLOR / GROUP EVALUATION HELPERS ----
  private isBlank(v: any): boolean {
    if (v === null || v === undefined) return true;
    if (typeof v === 'string' && v.trim() === '') return true;
    if (Array.isArray(v) && v.length === 0) return true;
    return false;
  }

  private scalarOf(v: any): string {
    if (v === null || v === undefined) return '';
    if (typeof v === 'object' && !Array.isArray(v)) {
      return String(v.Title ?? v.title ?? v.name ?? v.id ?? '');
    }
    if (Array.isArray(v)) {
      return v.map((item) => this.scalarOf(item)).join(', ');
    }
    return String(v);
  }

  private resolveDynamicToken(val: any, userCtx?: { id: string; email: string; display_name: string }): any {
    if (val === '$currentUser' && userCtx) {
      return userCtx.email || userCtx.display_name || userCtx.id;
    }
    return val;
  }

  private isDateFieldUidt(uidt?: string | null): boolean {
    return Boolean(
      uidt &&
        [
          UITypes.Date,
          UITypes.DateTime,
          UITypes.CreatedTime,
          UITypes.LastModifiedTime,
        ].includes(uidt as UITypes),
    );
  }

  private evaluateSingleCondition(
    row: RecordDto,
    fieldTitle: string,
    op: FilterComparisonOp | string,
    rawTarget: any,
    userCtx?: { id: string; email: string; display_name: string },
    fieldUidt?: string | null,
  ): boolean {
    const val = row[fieldTitle];
    const target = this.resolveDynamicToken(rawTarget, userCtx);
    const strVal = this.scalarOf(val);
    const strTarget = target === null || target === undefined ? '' : String(target);
    const isDateEval =
      this.isDateFieldUidt(fieldUidt) ||
      ['isBefore', 'isAfter', 'isOnOrBefore', 'isOnOrAfter'].includes(op) ||
      Boolean(target && typeof target === 'object' && !Array.isArray(target) && 'mode' in target);

    switch (op) {
      case 'isBlank':
      case 'is_empty':
        return this.isBlank(val);
      case 'isNotBlank':
      case 'is_not_empty':
        return !this.isBlank(val);
      case 'isChecked':
        return Boolean(val);
      case 'isUnchecked':
        return !val;
      case 'eq':
      case 'is': {
        if (isDateEval) {
          const targetDate = resolveConditionDateUtc(target);
          if (!targetDate) return true;
          const cellDate = parseIsoDate(val);
          if (!cellDate) return false;
          return cellDate.getTime() === targetDate.getTime();
        }
        if (typeof val === 'number' && strTarget !== '') return val === Number(target);
        if (typeof val === 'boolean') return String(val) === strTarget.toLowerCase();
        return strVal === strTarget;
      }
      case 'neq':
      case 'isNot': {
        if (isDateEval) {
          const targetDate = resolveConditionDateUtc(target);
          if (!targetDate) return true;
          const cellDate = parseIsoDate(val);
          if (!cellDate) return true;
          return cellDate.getTime() !== targetDate.getTime();
        }
        if (typeof val === 'number' && strTarget !== '') return val !== Number(target);
        return strVal !== strTarget;
      }
      case 'eq_ci':
        return strVal.toLowerCase() === strTarget.toLowerCase();
      case 'neq_ci':
        return strVal.toLowerCase() !== strTarget.toLowerCase();
      case 'like':
      case 'contains':
        return strVal.toLowerCase().includes(strTarget.toLowerCase());
      case 'notLike':
      case 'not_contains':
        return !strVal.toLowerCase().includes(strTarget.toLowerCase());
      case 'gt':
        return Number(val) > Number(target);
      case 'lt':
        return Number(val) < Number(target);
      case 'gte':
        return Number(val) >= Number(target);
      case 'lte':
        return Number(val) <= Number(target);
      case 'anyOf': {
        const set = Array.isArray(target) ? target.map(String) : strTarget.split(',').map((s) => s.trim());
        const vals = Array.isArray(val) ? val.map((x) => this.scalarOf(x)) : [strVal];
        return vals.some((v) => set.includes(v));
      }
      case 'notAnyOf': {
        const set = Array.isArray(target) ? target.map(String) : strTarget.split(',').map((s) => s.trim());
        const vals = Array.isArray(val) ? val.map((x) => this.scalarOf(x)) : [strVal];
        return !vals.some((v) => set.includes(v));
      }
      case 'isAfter': {
        const targetDate = resolveConditionDateUtc(target);
        if (!targetDate) return true;
        const cellDate = parseIsoDate(val);
        if (!cellDate) return false;
        return cellDate.getTime() > targetDate.getTime();
      }
      case 'isBefore': {
        const targetDate = resolveConditionDateUtc(target);
        if (!targetDate) return true;
        const cellDate = parseIsoDate(val);
        if (!cellDate) return false;
        return cellDate.getTime() < targetDate.getTime();
      }
      case 'isOnOrAfter': {
        const targetDate = resolveConditionDateUtc(target);
        if (!targetDate) return true;
        const cellDate = parseIsoDate(val);
        if (!cellDate) return false;
        return cellDate.getTime() >= targetDate.getTime();
      }
      case 'isOnOrBefore': {
        const targetDate = resolveConditionDateUtc(target);
        if (!targetDate) return true;
        const cellDate = parseIsoDate(val);
        if (!cellDate) return false;
        return cellDate.getTime() <= targetDate.getTime();
      }
      default:
        return true;
    }
  }

  private evaluateFilterTree(
    row: RecordDto,
    filters: any[],
    fieldById: Map<string, any>,
    parentId: string | null = null,
    userCtx?: { id: string; email: string; display_name: string },
  ): boolean {
    const rawSiblings = filters.filter(
      (f) => f.is_enabled !== false && (f.parent_group_id ?? null) === parentId,
    );
    const siblings = rawSiblings.filter((node) => {
      if (node.is_group) return true;
      if (!node.field_id) return false;
      const field = fieldById.get(node.field_id);
      if (!field) return false;
      return isConditionValueComplete(
        node.comparison_op || 'eq',
        node.value_json,
        this.isDateFieldUidt(field.uidt),
      );
    });
    if (siblings.length === 0) return true;

    let result = true;
    for (let i = 0; i < siblings.length; i++) {
      const node = siblings[i];
      let matched = true;
      if (node.is_group) {
        matched = this.evaluateFilterTree(row, filters, fieldById, node.id, userCtx);
      } else if (node.field_id) {
        const field = fieldById.get(node.field_id);
        if (field) {
          matched = this.evaluateSingleCondition(
            row,
            field.title,
            node.comparison_op || 'eq',
            node.value_json,
            userCtx,
            field.uidt,
          );
        }
      }

      if (i === 0) {
        result = matched;
      } else if ((node.logical_op || 'and') === 'or') {
        result = result || matched;
      } else {
        result = result && matched;
      }
    }
    return result;
  }

  private computeAggregations(records: RecordDto[], fields: any[], viewFields: any[]) {
    const vfByFieldId = new Map(viewFields.map((vf) => [vf.field_id, vf]));
    const out: Record<string, { type: string; value: number | string | null }> = {};
    const total = records.length;

    for (const f of fields) {
      const agg = vfByFieldId.get(f.id)?.aggregation || 'none';
      if (agg === 'none') continue;

      const vals = records.map((r) => r[f.title]);
      const nonEmpty = vals.filter((v) => !this.isBlank(v));
      const nums = nonEmpty.map((v) => Number(v)).filter((n) => !Number.isNaN(n));

      let value: number | string | null = null;
      switch (agg) {
        case 'count':
          value = total;
          break;
        case 'empty':
          value = total - nonEmpty.length;
          break;
        case 'filled':
          value = nonEmpty.length;
          break;
        case 'percent_empty':
          value = total ? `${Math.round(((total - nonEmpty.length) / total) * 100)}%` : '0%';
          break;
        case 'percent_filled':
          value = total ? `${Math.round((nonEmpty.length / total) * 100)}%` : '0%';
          break;
        case 'checked':
          value = vals.filter((v) => Boolean(v)).length;
          break;
        case 'unchecked':
          value = vals.filter((v) => !v).length;
          break;
        case 'percent_checked':
          value = total ? `${Math.round((vals.filter((v) => Boolean(v)).length / total) * 100)}%` : '0%';
          break;
        case 'percent_unchecked':
          value = total ? `${Math.round((vals.filter((v) => !v).length / total) * 100)}%` : '0%';
          break;
        case 'unique':
          value = new Set(nonEmpty.map((v) => this.scalarOf(v))).size;
          break;
        case 'percent_unique': {
          const uniq = new Set(nonEmpty.map((v) => this.scalarOf(v))).size;
          value = total ? `${Math.round((uniq / total) * 100)}%` : '0%';
          break;
        }
        case 'sum':
          value = nums.reduce((a, b) => a + b, 0);
          break;
        case 'avg':
          value = nums.length ? Number((nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(2)) : 0;
          break;
        case 'min':
          value = nums.length ? Math.min(...nums) : null;
          break;
        case 'max':
          value = nums.length ? Math.max(...nums) : null;
          break;
        case 'median': {
          if (nums.length === 0) {
            value = null;
          } else {
            const sorted = [...nums].sort((a, b) => a - b);
            const mid = Math.floor(sorted.length / 2);
            const med =
              sorted.length % 2 === 0
                ? (sorted[mid - 1] + sorted[mid]) / 2
                : sorted[mid];
            value = Number(med.toFixed(2));
          }
          break;
        }
        case 'range':
          value = nums.length
            ? Number((Math.max(...nums) - Math.min(...nums)).toFixed(2))
            : null;
          break;
        case 'earliest_date':
        case 'latest_date':
        case 'date_range': {
          const timestamps = nonEmpty
            .map((v) => ({ raw: String(v), ts: new Date(String(v)).getTime() }))
            .filter((x) => !Number.isNaN(x.ts))
            .sort((a, b) => a.ts - b.ts);
          if (timestamps.length === 0) {
            value = null;
          } else if (agg === 'earliest_date') {
            value = timestamps[0].raw;
          } else if (agg === 'latest_date') {
            value = timestamps[timestamps.length - 1].raw;
          } else {
            const diffDays = Math.round(
              (timestamps[timestamps.length - 1].ts - timestamps[0].ts) / (1000 * 60 * 60 * 24),
            );
            value = `${diffDays} ${diffDays === 1 ? 'day' : 'days'}`;
          }
          break;
        }
      }
      out[f.title] = { type: agg, value };
    }
    return out;
  }

  private buildGroupTree(
    records: RecordDto[],
    activeGroups: any[],
    fieldById: Map<string, any>,
    level = 0,
  ): any[] {
    const grp = activeGroups[level];
    if (!grp) return [];
    const field = fieldById.get(grp.field_id);
    if (!field) return [];

    const buckets = new Map<string, { rawValue: any; rows: RecordDto[] }>();
    for (const r of records) {
      const rawVal = r[field.title];
      const key = this.isBlank(rawVal) ? '__EMPTY__' : this.scalarOf(rawVal);
      if (!buckets.has(key)) buckets.set(key, { rawValue: rawVal, rows: [] });
      buckets.get(key)!.rows.push(r);
    }

    const optionOrder = new Map<string, number>();
    if (field.uidt === UITypes.SingleSelect || field.uidt === UITypes.MultiSelect) {
      const opts = Array.isArray(field.options_json?.options) ? field.options_json.options : [];
      opts.forEach((opt: any, idx: number) => {
        if (opt?.title !== undefined && opt?.title !== null) {
          optionOrder.set(String(opt.title), idx);
        }
      });
    }

    const entries = Array.from(buckets.entries()).sort(([ka], [kb]) => {
      if (ka === '__EMPTY__') return grp.direction === 'desc' ? -1 : 1;
      if (kb === '__EMPTY__') return grp.direction === 'desc' ? 1 : -1;
      if (optionOrder.size > 0) {
        const ia = optionOrder.has(ka) ? optionOrder.get(ka)! : Number.MAX_SAFE_INTEGER;
        const ib = optionOrder.has(kb) ? optionOrder.get(kb)! : Number.MAX_SAFE_INTEGER;
        if (ia !== ib) {
          const cmp = ia - ib;
          return grp.direction === 'desc' ? -cmp : cmp;
        }
      }
      const cmp = ka.localeCompare(kb, undefined, { numeric: true });
      return grp.direction === 'desc' ? -cmp : cmp;
    });

    return entries.map(([key, bucket]) => {
      const node: any = {
        level,
        groupId: grp.id,
        fieldId: field.id,
        fieldTitle: field.title,
        key,
        value: key === '__EMPTY__' ? null : bucket.rawValue,
        count: bucket.rows.length,
      };
      if (level + 1 < activeGroups.length) {
        node.children = this.buildGroupTree(bucket.rows, activeGroups, fieldById, level + 1);
      } else {
        node.records = bucket.rows;
      }
      return node;
    });
  }

  async listByView(
    baseId: string,
    tableId: string,
    viewId: string,
    user: AuthenticatedUser | { id: string; email: string; display_name: string },
    query: { offset?: number; limit?: number; search?: string },
  ) {
    const userOrId: AuthenticatedUser | string =
      'authType' in user ? user : user.id;
    const ctx = await this.loadTableContext(baseId, tableId, userOrId, 'view');
    const { table, fields, visibleFields, hiddenFieldIds } = ctx;

    // View-level ACL check
    const viewPerms = await this.security.resolveResourcePermissions(ctx.accessCtx, 'view', viewId);
    if (!viewPerms.can_view) {
      throw new ForbiddenException('Permission denied: you do not have access to this view');
    }

    const [view, viewFields, filters, sorts, groups, colorRules, rlsPolicies] = await Promise.all([
      this.db.meta('views').where({ id: viewId }).first(),
      this.db.meta('view_fields').where({ view_id: viewId }).orderBy('order_index', 'asc'),
      this.db.meta('view_filters').where({ view_id: viewId }).orderBy('order_index', 'asc'),
      this.db.meta('view_sorts').where({ view_id: viewId }).orderBy('order_index', 'asc'),
      this.db.meta('view_groups').where({ view_id: viewId }).orderBy('order_index', 'asc'),
      this.db.meta('view_color_rules').where({ view_id: viewId }).orderBy('order_index', 'asc'),
      this.security.getActiveRlsPolicies(ctx.accessCtx, tableId, 'read'),
    ]);

    const fieldById = new Map(visibleFields.map((f) => [f.id, f]));

    const q = this.tableBuilder(ctx);
    // M4.2 RLS Query Injector inside Knex!
    this.security.applyRlsToKnexQuery(q, fields, rlsPolicies, ctx.rlsUserCtx);

    if (!ctx.isExternal) {
      q.orderBy('nc_order', 'asc').orderBy(ctx.pkColumn, 'asc');
    } else {
      q.orderBy(ctx.pkColumn, 'asc');
    }

    if (query.search && query.search.trim()) {
      if (!ctx.isExternal) {
        q.andWhereRaw('_nc_search_text ILIKE ?', [`%${query.search.trim()}%`]);
      } else {
        const textCols = visibleFields
          .filter((f) => !this.ddl.isVirtualUidt(f.uidt))
          .slice(0, 8)
          .map((f) => f.column_name);
        if (textCols.length > 0) {
          q.andWhere((sb) => {
            textCols.forEach((col, i) => {
              const fn = i === 0 ? 'whereRaw' : 'orWhereRaw';
              sb[fn](`COALESCE(??::text, '') ILIKE ?`, [col, `%${query.search!.trim()}%`]);
            });
          });
        }
      }
    }

    const rawRows = await q.limit(5000);
    let hydrated = await this.hydrateRows(baseId, table, fields, rawRows);
    hydrated = this.stripHiddenFields(hydrated, hiddenFieldIds, fields);

    // Apply nested Filter Groups + $currentUser
    if (filters.length > 0) {
      hydrated = hydrated.filter((row) =>
        this.evaluateFilterTree(row, filters, fieldById, null, user),
      );
    }

    // Apply multi-column Sorts
    if (sorts.length > 0) {
      hydrated.sort((a, b) => {
        for (const s of sorts) {
          const f = fieldById.get(s.field_id);
          if (!f) continue;
          const va = a[f.title];
          const vb = b[f.title];
          let cmp = 0;
          if (typeof va === 'number' && typeof vb === 'number') cmp = va - vb;
          else cmp = this.scalarOf(va).localeCompare(this.scalarOf(vb), undefined, { numeric: true });
          if (cmp !== 0) return s.direction === 'desc' ? -cmp : cmp;
        }
        return 0;
      });
    }

    // Evaluate Row & Cell Color Rules (Airtable Pro/Team colorConfig takes precedence, falling back to legacy view_color_rules)
    const rowColors: Record<string, string> = {};
    const cellColors: Record<string, Record<string, string>> = {};
    const colorConfig = (view?.meta_json as any)?.colorConfig as ViewColorConfig | undefined;

    if (colorConfig && colorConfig.mode === 'selectField' && colorConfig.selectFieldId) {
      const selField = fieldById.get(colorConfig.selectFieldId);
      if (selField) {
        const opts = Array.isArray(selField.options_json?.options)
          ? selField.options_json.options
          : [];
        for (const row of hydrated) {
          const rawVal = row[selField.title];
          if (rawVal === null || rawVal === undefined || rawVal === '') continue;
          const strVal = String(rawVal);
          const optIdx = opts.findIndex((o: any) => String(o?.title ?? '') === strVal);
          if (optIdx >= 0) {
            const opt = opts[optIdx];
            rowColors[String(row.id)] =
              opt?.color || AIRTABLE_40_COLORS[optIdx % 10].bg;
          }
        }
      }
    } else if (colorConfig && colorConfig.mode === 'conditions') {
      const rules = Array.isArray(colorConfig.rules) ? colorConfig.rules : [];
      for (const row of hydrated) {
        let matchedColor: string | null = null;
        for (const rule of rules) {
          if (!rule?.color) continue;
          const clauses = Array.isArray(rule.conditions) ? rule.conditions : [];
          const completeClauses = clauses.filter((cl: any) => {
            const f = cl?.fieldId ? fieldById.get(cl.fieldId) : null;
            if (!f) return false;
            return isConditionValueComplete(
              cl.op || 'eq',
              cl.value,
              this.isDateFieldUidt(f.uidt),
            );
          });
          if (completeClauses.length === 0) continue;
          const conj = rule.conjunction === 'or' ? 'or' : 'and';
          const evaluateClause = (cl: any) => {
            const f = cl?.fieldId ? fieldById.get(cl.fieldId) : null;
            if (!f) return false;
            return this.evaluateSingleCondition(
              row,
              f.title,
              (cl.op || 'eq') as FilterComparisonOp,
              cl.value,
              user,
              f.uidt,
            );
          };
          const ok =
            conj === 'or'
              ? completeClauses.some(evaluateClause)
              : completeClauses.every(evaluateClause);
          if (ok) {
            matchedColor = rule.color;
            break; // First matching color rule wins (Airtable behavior)
          }
        }
        if (matchedColor) {
          rowColors[String(row.id)] = matchedColor;
        } else if (colorConfig.defaultColor) {
          rowColors[String(row.id)] = colorConfig.defaultColor;
        }
      }
    } else if (colorRules.length > 0) {
      for (const row of hydrated) {
        for (const rule of colorRules) {
          const cond = rule.condition_json || {};
          const condField = cond.field_id ? fieldById.get(cond.field_id) : null;
          const condVal = cond.value !== undefined ? cond.value : cond.value_json;
          const matches = condField
            ? isConditionValueComplete(
                cond.comparison_op || 'eq',
                condVal,
                this.isDateFieldUidt(condField.uidt),
              ) &&
              this.evaluateSingleCondition(
                row,
                condField.title,
                cond.comparison_op || 'eq',
                condVal,
                user,
                condField.uidt,
              )
            : Boolean(cond.always);
          if (!matches) continue;

          if (rule.scope === 'cell' && rule.target_field_id) {
            const tf = fieldById.get(rule.target_field_id);
            if (tf) {
              if (!cellColors[String(row.id)]) cellColors[String(row.id)] = {};
              cellColors[String(row.id)][tf.title] = rule.color_hex;
            }
          } else {
            rowColors[String(row.id)] = rule.color_hex;
          }
        }
      }
    }

    const aggregations = this.computeAggregations(hydrated, visibleFields, viewFields);
    const activeGroups = groups.filter((g: any) => g.is_enabled !== false);
    const groupTree =
      activeGroups.length > 0 ? this.buildGroupTree(hydrated, activeGroups, fieldById, 0) : null;

    const totalRows = hydrated.length;
    const offset = Math.max(Number(query.offset || 0), 0);
    const limit = Math.min(Math.max(Number(query.limit || 200), 1), 2000);
    const paged = hydrated.slice(offset, offset + limit);

    return {
      records: paged,
      pageInfo: {
        totalRows,
        page: Math.floor(offset / limit) + 1,
        pageSize: limit,
        isFirstPage: offset === 0,
        isLastPage: offset + paged.length >= totalRows,
      },
      meta: {
        rowColors,
        cellColors,
        aggregations,
        groups: groupTree,
      },
    };
  }

  async calendarData(
    baseId: string,
    tableId: string,
    viewId: string,
    user: AuthenticatedUser | { id: string; email: string; display_name: string },
    query: { from_date?: string; to_date?: string; date_field?: string },
  ) {
    const viewRes = await this.listByView(baseId, tableId, viewId, user, { offset: 0, limit: 1000 });
    const fromMs = query.from_date ? new Date(query.from_date).getTime() : null;
    const toMs = query.to_date ? new Date(query.to_date).getTime() : null;

    if (!fromMs && !toMs) return viewRes;
    const dateField = query.date_field;
    const filtered = viewRes.records.filter((r) => {
      const raw = dateField ? r[dateField] : r.created_at;
      if (!raw) return false;
      const ms = new Date(String(raw)).getTime();
      if (Number.isNaN(ms)) return false;
      if (fromMs && ms < fromMs) return false;
      if (toMs && ms > toMs) return false;
      return true;
    });

    return { ...viewRes, records: filtered };
  }

  async list(
    baseId: string,
    tableId: string,
    userOrId: AuthenticatedUser | string,
    query: {
      page?: number;
      pageSize?: number;
      offset?: number;
      limit?: number;
      search?: string;
      sort?: string;
      fields?: string[];
    },
  ): Promise<PaginatedRecordsResponse> {
    const ctx = await this.loadTableContext(baseId, tableId, userOrId, 'view');
    const { table, fields, visibleFields, hiddenFieldIds } = ctx;
    const rlsPolicies = await this.security.getActiveRlsPolicies(ctx.accessCtx, tableId, 'read');

    const pageSize = Math.min(Math.max(Number(query.pageSize || query.limit || 25), 1), 1000);
    const page = Math.max(Number(query.page || 1), 1);
    const offset =
      query.offset !== undefined ? Math.max(Number(query.offset), 0) : (page - 1) * pageSize;

    const baseQuery = () => {
      const q = this.tableBuilder(ctx);
      // M4.2 RLS Query Injector inside Knex!
      this.security.applyRlsToKnexQuery(q, fields, rlsPolicies, ctx.rlsUserCtx);

      if (query.search && query.search.trim()) {
        if (!ctx.isExternal) {
          q.andWhereRaw('_nc_search_text ILIKE ?', [`%${query.search.trim()}%`]);
        } else {
          const textCols = visibleFields
            .filter((f) => !this.ddl.isVirtualUidt(f.uidt))
            .slice(0, 8)
            .map((f) => f.column_name);
          if (textCols.length > 0) {
            q.andWhere((sb) => {
              textCols.forEach((col, i) => {
                const fn = i === 0 ? 'whereRaw' : 'orWhereRaw';
                sb[fn](`COALESCE(??::text, '') ILIKE ?`, [col, `%${query.search!.trim()}%`]);
              });
            });
          }
        }
      }
      return q;
    };

    const countRow = await baseQuery().count<{ count: string }>('* as count').first();
    const totalRows = Number(countRow?.count || 0);

    const dataQuery = baseQuery();
    if (query.sort) {
      const desc = query.sort.startsWith('-');
      const targetName = desc ? query.sort.slice(1) : query.sort;
      const matched = visibleFields.find(
        (f) =>
          (f.title.toLowerCase() === targetName.toLowerCase() ||
            f.column_name.toLowerCase() === targetName.toLowerCase()) &&
          !this.ddl.isVirtualUidt(f.uidt),
      );
      if (matched) {
        dataQuery.orderBy(matched.column_name, desc ? 'desc' : 'asc');
      } else if (['id', 'created_at', 'updated_at', 'nc_order', ctx.pkColumn].includes(targetName)) {
        dataQuery.orderBy(targetName, desc ? 'desc' : 'asc');
      }
    } else if (!ctx.isExternal) {
      dataQuery.orderBy('nc_order', 'asc').orderBy(ctx.pkColumn, 'asc');
    } else {
      dataQuery.orderBy(ctx.pkColumn, 'asc');
    }

    const rawRows = await dataQuery.limit(pageSize).offset(offset);
    let records = await this.hydrateRows(baseId, table, fields, rawRows);
    records = this.stripHiddenFields(records, hiddenFieldIds, fields);

    if (query.fields && query.fields.length > 0) {
      const allow = new Set(['id', ...query.fields]);
      records = records.map((r) => {
        const projected: RecordDto = { id: r.id };
        for (const k of allow) {
          if (k in r) projected[k] = r[k];
        }
        return projected;
      });
    }

    return {
      records,
      pageInfo: {
        totalRows,
        page,
        pageSize,
        isFirstPage: page <= 1,
        isLastPage: offset + records.length >= totalRows,
      },
    };
  }

  async getOne(
    baseId: string,
    tableId: string,
    rowId: string | number,
    userOrId: AuthenticatedUser | string,
  ): Promise<RecordDto> {
    const ctx = await this.loadTableContext(baseId, tableId, userOrId, 'view');
    const { table, fields, hiddenFieldIds, pkColumn } = ctx;
    const rlsPolicies = await this.security.getActiveRlsPolicies(ctx.accessCtx, tableId, 'read');

    const pkVal = /^\d+$/.test(String(rowId)) ? Number(rowId) : rowId;
    const q = this.tableBuilder(ctx).where(pkColumn, pkVal);
    this.security.applyRlsToKnexQuery(q, fields, rlsPolicies, ctx.rlsUserCtx);

    const raw = await q.first();
    if (!raw) throw new NotFoundException('Record not found');
    const [hydrated] = await this.hydrateRows(baseId, table, fields, [raw]);
    return this.stripHiddenFields([hydrated], hiddenFieldIds, fields)[0];
  }

  private assertEditableFields(
    input: Record<string, any>,
    fields: any[],
    readOnlyFieldIds: Set<string>,
    source: 'grid' | 'form' | 'automation' = 'grid',
  ): void {
    if (!input) return;
    for (const f of fields) {
      const hasInput =
        Object.prototype.hasOwnProperty.call(input, f.title) ||
        Object.prototype.hasOwnProperty.call(input, f.column_name);
      if (!hasInput) continue;

      if (readOnlyFieldIds.has(f.id)) {
        throw new ForbiddenException(
          `Field "${f.title}" is read-only or hidden for your role/permissions`,
        );
      }

      const lock = f.options_json?.readOnlyLock;
      if (lock?.locked === true) {
        if (source === 'form' && lock.allowForms === true) continue;
        if (source === 'automation' && lock.allowAutomations === true) continue;
        throw new ForbiddenException(`Field "${f.title}" is locked for editing`);
      }
    }
  }

  async create(
    baseId: string,
    tableId: string,
    userOrId: AuthenticatedUser | string,
    body: Record<string, any> | Array<Record<string, any>>,
  ): Promise<RecordDto | RecordDto[]> {
    const ctx = await this.loadTableContext(baseId, tableId, userOrId, 'create');
    const { table, fields, hiddenFieldIds, readOnlyFieldIds, isExternal, pkColumn } = ctx;
    const userId = ctx.accessCtx.user.id;
    const isBulk = Array.isArray(body);
    const items = isBulk ? body : [body];

    for (const item of items) {
      this.assertEditableFields(item || {}, fields, readOnlyFieldIds);
    }

    let nextOrder = 1;
    if (!isExternal) {
      const maxOrderRow = await this.tableBuilder(ctx)
        .max<{ max: number | null }>('nc_order as max')
        .first();
      nextOrder = Number(maxOrderRow?.max || 0) + 1;
    }

    const insertedRaw: any[] = [];
    for (const item of items) {
      const { sqlValues, pendingLinks } = this.extractWritePayload(item || {}, fields, true);
      try {
        const insertPayload = isExternal
          ? { ...sqlValues }
          : {
              ...sqlValues,
              nc_order: nextOrder++,
              created_by: userId,
              updated_by: userId,
            };

        const insertQuery = ctx.schema
          ? ctx.client.withSchema(ctx.schema).table(table.table_name)
          : ctx.client.table(table.table_name);
        const [inserted] = await insertQuery.insert(insertPayload).returning('*');

        if (!isExternal) {
          for (const pl of pendingLinks) {
            await this.relationsService.linkRecords(
              tableId,
              inserted[pkColumn] ?? inserted.id,
              pl.field.id,
              pl.targetIds,
              userId,
            );
          }
          const fresh = await this.tableBuilder(ctx)
            .where(pkColumn, inserted[pkColumn] ?? inserted.id)
            .first();
          insertedRaw.push(fresh || inserted);
        } else {
          insertedRaw.push(inserted);
        }
      } catch (err: any) {
        if (err?.code === '23505') {
          throw new ConflictException(
            `Unique constraint violation: duplicate value (${err?.detail || err?.constraint || 'unique field'})`,
          );
        }
        throw err;
      }
    }

    let hydrated = await this.hydrateRows(baseId, table, fields, insertedRaw);
    hydrated = this.stripHiddenFields(hydrated, hiddenFieldIds, fields);

    for (const rec of hydrated) {
      const changes: RevisionChangeItem[] = fields
        .filter((f) => rec[f.title] !== null && rec[f.title] !== undefined && !f.is_system)
        .map((f) => ({
          fieldId: f.id,
          fieldTitle: f.title,
          oldValue: null,
          newValue: rec[f.title],
        }));
      await this.collaboration.logRevision(baseId, tableId, rec.id, 'create', changes, userId);
      await this.audit.log({
        workspaceId: ctx.accessCtx.base.workspace_id,
        baseId,
        actorId: userId,
        actorEmail: ctx.accessCtx.user.email,
        category: 'record',
        action: 'record.create',
        resourceType: 'record',
        resourceId: String(rec.id),
        metadata: { tableId },
      });
      this.realtime.emitRecordEvent(baseId, 'record:created', { tableId, record: rec });
      this.dispatchAutomation({
        baseId,
        tableId,
        webhookEvent: 'after.insert',
        workflowTrigger: 'record.created',
        record: rec,
      });

      // Wave 1: Non-blocking AI Field Auto-Run on new record creation (error-isolated)
      const autoAiFields = fields.filter(
        (f) =>
          Boolean(f.options_json?.ai_auto_run) &&
          Boolean(f.options_json?.ai_prompt || f.options_json?.aiPrompt || f.options_json?.prompt),
      );
      if (autoAiFields.length > 0 && !isExternal) {
        this.dispatchAiAutoRunFields(baseId, tableId, rec.id, autoAiFields, ctx.accessCtx.user);
      }
    }

    return isBulk ? hydrated : hydrated[0];
  }

  private dispatchAiAutoRunFields(
    baseId: string,
    tableId: string,
    rowId: string | number,
    autoFields: any[],
    user: AuthenticatedUser,
  ): void {
    try {
      const nocoAi = this.moduleRef.get<any>('RoyAiService', { strict: false });
      if (!nocoAi || typeof nocoAi.runAiPromptOnRecord !== 'function') return;
      void (async () => {
        for (const fld of autoFields) {
          try {
            await nocoAi.runAiPromptOnRecord(baseId, tableId, String(rowId), user, {
              fieldId: fld.id,
            });
          } catch {
            // Isolated per-field error — never affects record creation
          }
        }
      })();
    } catch {
      // RoyAiService optional
    }
  }

  async update(
    baseId: string,
    tableId: string,
    rowId: string | number,
    userOrId: AuthenticatedUser | string,
    body: Record<string, any>,
  ): Promise<RecordDto> {
    const ctx = await this.loadTableContext(baseId, tableId, userOrId, 'edit');
    const { table, fields, readOnlyFieldIds, isExternal, pkColumn } = ctx;
    const userId = ctx.accessCtx.user.id;

    this.assertEditableFields(body || {}, fields, readOnlyFieldIds);

    const pkVal = /^\d+$/.test(String(rowId)) ? Number(rowId) : rowId;
    const existing = await this.tableBuilder(ctx).where(pkColumn, pkVal).first();
    if (!existing) throw new NotFoundException('Record not found');

    // Enforce RLS for update (and read) policies
    const [updateRls, readRls] = await Promise.all([
      this.security.getActiveRlsPolicies(ctx.accessCtx, tableId, 'update'),
      this.security.getActiveRlsPolicies(ctx.accessCtx, tableId, 'read'),
    ]);
    const activeUpdatePolicies = updateRls.length > 0 ? updateRls : readRls;
    if (!this.security.matchesRlsPolicies(existing, fields, activeUpdatePolicies, ctx.rlsUserCtx)) {
      throw new ForbiddenException('Row-Level Security policy denies updating this record');
    }

    const [beforeHydrated] = await this.hydrateRows(baseId, table, fields, [existing]);
    const { sqlValues, pendingLinks } = this.extractWritePayload(body || {}, fields, false);

    try {
      const updatePayload = isExternal
        ? { ...sqlValues }
        : {
            ...sqlValues,
            updated_at: new Date(),
            updated_by: userId,
          };

      if (Object.keys(updatePayload).length > 0) {
        await this.tableBuilder(ctx).where(pkColumn, pkVal).update(updatePayload);
      }

      if (!isExternal) {
        for (const pl of pendingLinks) {
          await this.relationsService.linkRecords(
            tableId,
            Number(rowId),
            pl.field.id,
            pl.targetIds,
            userId,
          );
        }
      }
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new ConflictException(
          `Unique constraint violation: duplicate value (${err?.detail || err?.constraint || 'unique field'})`,
        );
      }
      throw err;
    }

    const afterHydrated = await this.getOne(baseId, tableId, rowId, userOrId);

    // Log field-level revision diff
    const changes: RevisionChangeItem[] = [];
    for (const f of fields) {
      if (f.is_system || f.is_computed) continue;
      const oldVal = beforeHydrated[f.title];
      const newVal = afterHydrated[f.title];
      if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
        changes.push({
          fieldId: f.id,
          fieldTitle: f.title,
          oldValue: oldVal,
          newValue: newVal,
        });
      }
    }
    if (changes.length > 0) {
      await this.collaboration.logRevision(baseId, tableId, rowId, 'update', changes, userId);
    }

    await this.audit.log({
      workspaceId: ctx.accessCtx.base.workspace_id,
      baseId,
      actorId: userId,
      actorEmail: ctx.accessCtx.user.email,
      category: 'record',
      action: 'record.update',
      resourceType: 'record',
      resourceId: String(rowId),
      metadata: { tableId, changedFields: changes.map((c) => c.fieldTitle) },
    });

    this.realtime.emitRecordEvent(baseId, 'record:updated', {
      tableId,
      rowId: pkVal,
      record: afterHydrated,
    });
    this.dispatchAutomation({
      baseId,
      tableId,
      webhookEvent: 'after.update',
      workflowTrigger: 'record.updated',
      record: afterHydrated,
      previousRecord: beforeHydrated,
      changedFieldIds: changes.map((c) => c.fieldId).filter(Boolean) as string[],
    });
    return afterHydrated;
  }

  async softDelete(
    baseId: string,
    tableId: string,
    rowId: string | number,
    userOrId: AuthenticatedUser | string,
  ) {
    const ctx = await this.loadTableContext(baseId, tableId, userOrId, 'delete');
    const { table, fields, isExternal, pkColumn } = ctx;
    const userId = ctx.accessCtx.user.id;
    const pkVal = /^\d+$/.test(String(rowId)) ? Number(rowId) : rowId;

    const existing = await this.tableBuilder(ctx).where(pkColumn, pkVal).first();
    if (!existing) throw new NotFoundException('Record not found');

    // Enforce RLS for delete (and read) policies
    const [deleteRls, readRls] = await Promise.all([
      this.security.getActiveRlsPolicies(ctx.accessCtx, tableId, 'delete'),
      this.security.getActiveRlsPolicies(ctx.accessCtx, tableId, 'read'),
    ]);
    const activeDeletePolicies = deleteRls.length > 0 ? deleteRls : readRls;
    if (!this.security.matchesRlsPolicies(existing, fields, activeDeletePolicies, ctx.rlsUserCtx)) {
      throw new ForbiddenException('Row-Level Security policy denies deleting this record');
    }

    let trashItemId: string | null = null;
    if (isExternal) {
      await this.tableBuilder(ctx).where(pkColumn, pkVal).del();
    } else {
      const updated = await this.tableBuilder(ctx)
        .where(pkColumn, pkVal)
        .update({ nc_deleted_at: new Date(), updated_at: new Date(), updated_by: userId });
      if (!updated) throw new NotFoundException('Record not found');

      // Record entry in _nc_meta.trash_items for Project Trash restore & purge!
      const displayField = fields.find((f) => f.is_display_value) || fields[0];
      const title =
        (displayField && existing[displayField.column_name]
          ? String(existing[displayField.column_name])
          : `${table.title} #${pkVal}`);
      const retentionDays = Number(ctx.accessCtx.base.data_display_json?.trashRetentionDays || 30);
      trashItemId = generateShortId('trs');
      await this.db
        .meta('trash_items')
        .insert({
          id: trashItemId,
          base_id: baseId,
          entity_type: 'record',
          entity_id: String(pkVal),
          table_id: tableId,
          title,
          payload_json: existing,
          deleted_by: userId,
          expires_at: new Date(Date.now() + retentionDays * 86400000),
        })
        .catch(() => undefined);
    }

    await this.collaboration.logRevision(baseId, tableId, rowId, 'delete', [], userId);
    await this.audit.log({
      workspaceId: ctx.accessCtx.base.workspace_id,
      baseId,
      actorId: userId,
      actorEmail: ctx.accessCtx.user.email,
      category: 'record',
      action: 'record.delete',
      resourceType: 'record',
      resourceId: String(pkVal),
      metadata: { tableId },
    });
    this.realtime.emitRecordEvent(baseId, 'record:deleted', { tableId, rowId: pkVal });
    this.dispatchAutomation({
      baseId,
      tableId,
      webhookEvent: 'after.delete',
      workflowTrigger: 'record.deleted',
      record: { id: pkVal, ...existing },
    });
    return { deleted: true, id: pkVal, trashItemId };
  }

  private resolveAiField(fields: any[], rawKey?: string | null): any | null {
    if (!rawKey) return null;
    const needle = String(rawKey).trim().toLowerCase();
    if (!needle) return null;
    return (
      fields.find((f) => String(f.title || '').trim().toLowerCase() === needle) ||
      fields.find((f) => String(f.column_name || '').trim().toLowerCase() === needle) ||
      fields.find((f) => String(f.id || '').trim().toLowerCase() === needle) ||
      null
    );
  }

  private applyAiFiltersToQuery(
    q: Knex.QueryBuilder,
    fields: any[],
    filters?: Array<{ field: string; op: string; value: any }>,
  ): void {
    if (!Array.isArray(filters) || filters.length === 0) return;
    const numericUidts = new Set<string>([
      UITypes.Number,
      UITypes.Decimal,
      UITypes.Currency,
      UITypes.Percent,
      UITypes.Duration,
      UITypes.Rating,
      UITypes.Year,
    ]);

    for (const flt of filters) {
      if (!flt || !flt.field) continue;
      const fld = this.resolveAiField(fields, flt.field);
      if (!fld || !fld.column_name) {
        throw new BadRequestException(`Unknown filter field: "${flt.field}"`);
      }
      const col = fld.column_name;
      const op = String(flt.op || 'eq').toLowerCase();
      const val = flt.value;
      const isNum = numericUidts.has(fld.uidt);

      if (op === 'eq') {
        if (val === null || val === undefined || val === '') {
          q.whereNull(col);
        } else if (isNum && !Number.isNaN(Number(val))) {
          q.andWhere(col, '=', Number(val));
        } else {
          q.andWhereRaw('??::text = ?', [col, String(val)]);
        }
      } else if (op === 'neq') {
        if (val === null || val === undefined || val === '') {
          q.whereNotNull(col);
        } else if (isNum && !Number.isNaN(Number(val))) {
          q.andWhere(col, '<>', Number(val));
        } else {
          q.andWhereRaw('COALESCE(??::text, \'\') <> ?', [col, String(val)]);
        }
      } else if (op === 'gt' || op === 'gte' || op === 'lt' || op === 'lte') {
        const sqlOp = op === 'gt' ? '>' : op === 'gte' ? '>=' : op === 'lt' ? '<' : '<=';
        if (isNum && !Number.isNaN(Number(val))) {
          q.andWhere(col, sqlOp, Number(val));
        } else {
          q.andWhereRaw(`??::text ${sqlOp} ?`, [col, String(val ?? '')]);
        }
      } else if (op === 'contains') {
        q.andWhereRaw('??::text ILIKE ?', [col, `%${String(val ?? '')}%`]);
      } else {
        throw new BadRequestException(`Unsupported filter operator: "${op}"`);
      }
    }
  }

  async aggregateForAi(
    baseId: string,
    tableId: string,
    user: AuthenticatedUser,
    params: {
      operation: 'count' | 'sum' | 'avg' | 'min' | 'max';
      field?: string;
      groupBy?: string;
      filters?: Array<{ field: string; op: string; value: any }>;
    },
  ): Promise<{
    tableId: string;
    tableTitle: string;
    operation: string;
    field: string | null;
    groupBy: string | null;
    totalRowsMatched: number;
    value: number | string | null;
    groups?: Array<{ group: string | null; count: number; value: number | string | null }>;
  }> {
    const ctx = await this.loadTableContext(baseId, tableId, user, 'view');
    const rlsPolicies = await this.security.getActiveRlsPolicies(ctx.accessCtx, tableId, 'read');
    const op = String(params.operation || 'count').toLowerCase() as 'count' | 'sum' | 'avg' | 'min' | 'max';
    if (!['count', 'sum', 'avg', 'min', 'max'].includes(op)) {
      throw new BadRequestException(`Unsupported aggregate operation: "${op}"`);
    }

    const targetField = params.field ? this.resolveAiField(ctx.visibleFields, params.field) : null;
    if (op !== 'count' && !targetField) {
      throw new BadRequestException(
        `Operation "${op}" requires a valid field name. Available fields: ${ctx.visibleFields.map((f) => f.title).join(', ')}`,
      );
    }

    const groupField = params.groupBy ? this.resolveAiField(ctx.visibleFields, params.groupBy) : null;
    if (params.groupBy && !groupField) {
      throw new BadRequestException(
        `Unknown groupBy field: "${params.groupBy}". Available fields: ${ctx.visibleFields.map((f) => f.title).join(', ')}`,
      );
    }

    const q = this.tableBuilder(ctx);
    this.security.applyRlsToKnexQuery(q, ctx.fields, rlsPolicies, ctx.rlsUserCtx);
    this.applyAiFiltersToQuery(q, ctx.visibleFields, params.filters);

    const buildAggExpr = (): { sql: string; bindings: any[] } => {
      if (op === 'count') {
        return targetField
          ? { sql: 'COUNT(??)', bindings: [targetField.column_name] }
          : { sql: 'COUNT(*)', bindings: [] };
      }
      const col = targetField.column_name;
      if (op === 'sum' || op === 'avg') {
        const fn = op === 'sum' ? 'COALESCE(SUM(??::numeric), 0)' : 'AVG(??::numeric)';
        return { sql: fn, bindings: [col] };
      }
      const fn = op === 'min' ? 'MIN(??)' : 'MAX(??)';
      return { sql: fn, bindings: [col] };
    };

    const agg = buildAggExpr();

    if (groupField) {
      const rows = await q
        .select(
          ctx.client.raw('??::text AS grp_key', [groupField.column_name]),
          ctx.client.raw('COUNT(*)::int AS row_cnt'),
          ctx.client.raw(`${agg.sql} AS agg_val`, agg.bindings),
        )
        .groupBy(groupField.column_name)
        .orderBy('row_cnt', 'desc');

      const groups = rows.map((r: any) => ({
        group: r.grp_key ?? null,
        count: Number(r.row_cnt || 0),
        value:
          r.agg_val === null || r.agg_val === undefined
            ? null
            : op === 'count' || op === 'sum' || op === 'avg'
              ? Number(r.agg_val)
              : r.agg_val,
      }));
      const totalRowsMatched = groups.reduce((s, g) => s + g.count, 0);
      const overallVal =
        op === 'count'
          ? totalRowsMatched
          : op === 'sum'
            ? groups.reduce((s, g) => s + (Number(g.value) || 0), 0)
            : null;

      return {
        tableId: ctx.table.id,
        tableTitle: ctx.table.title,
        operation: op,
        field: targetField ? targetField.title : null,
        groupBy: groupField.title,
        totalRowsMatched,
        value: overallVal,
        groups,
      };
    }

    const row: any = await q
      .select(
        ctx.client.raw('COUNT(*)::int AS row_cnt'),
        ctx.client.raw(`${agg.sql} AS agg_val`, agg.bindings),
      )
      .first();

    const totalRowsMatched = Number(row?.row_cnt || 0);
    const value =
      row?.agg_val === null || row?.agg_val === undefined
        ? op === 'count' || op === 'sum'
          ? 0
          : null
        : op === 'count' || op === 'sum' || op === 'avg'
          ? Number(row.agg_val)
          : row.agg_val;

    return {
      tableId: ctx.table.id,
      tableTitle: ctx.table.title,
      operation: op,
      field: targetField ? targetField.title : null,
      groupBy: null,
      totalRowsMatched,
      value,
    };
  }

  async findMatchingRowIdsForAi(
    baseId: string,
    tableId: string,
    user: AuthenticatedUser,
    filters?: Array<{ field: string; op: string; value: any }>,
    limit = 500,
  ): Promise<{ totalMatched: number; rowIds: string[]; tableTitle: string }> {
    const ctx = await this.loadTableContext(baseId, tableId, user, 'edit');
    const rlsPolicies = await this.security.getActiveRlsPolicies(ctx.accessCtx, tableId, 'update');
    const q = this.tableBuilder(ctx);
    this.security.applyRlsToKnexQuery(q, ctx.fields, rlsPolicies, ctx.rlsUserCtx);
    this.applyAiFiltersToQuery(q, ctx.visibleFields, filters);

    const countRow: any = await q.clone().count('* as cnt').first();
    const totalMatched = Number(countRow?.cnt || 0);
    const idRows = await q.select(ctx.pkColumn).orderBy(ctx.pkColumn, 'asc').limit(limit);
    return {
      totalMatched,
      rowIds: idRows.map((r: any) => String(r[ctx.pkColumn])),
      tableTitle: ctx.table.title,
    };
  }
}
