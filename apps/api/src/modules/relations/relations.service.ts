import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { generateShortId, UITypes, type ErdGraphDto, type RelationType } from '@nc/shared';
import { DatabaseService } from '../../database/database.service';
import { BasesService } from '../bases/bases.service';
import { DdlService } from '../datasources/ddl.service';
import { CreateRelationDto } from './dto/relation.dto';

@Injectable()
export class RelationsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly basesService: BasesService,
    private readonly ddl: DdlService,
  ) {}

  async listByBase(baseId: string, userId: string) {
    await this.basesService.getById(baseId, userId);
    const tables = await this.db.meta('tables').where({ base_id: baseId }).select('id');
    const tableIds = tables.map((t: any) => t.id);
    if (tableIds.length === 0) return [];
    return this.db
      .meta('relations')
      .whereIn('source_table_id', tableIds)
      .orderBy('created_at', 'asc');
  }

  async getErdGraph(baseId: string, userId: string): Promise<ErdGraphDto> {
    await this.basesService.getById(baseId, userId);
    const tables = await this.db
      .meta('tables')
      .where({ base_id: baseId })
      .andWhere((qb) => qb.where('is_m2m_junction', false).orWhereNull('is_m2m_junction'))
      .orderBy('order_index', 'asc');
    const tableIds = tables.map((t: any) => t.id);

    const [fields, relations] =
      tableIds.length > 0
        ? await Promise.all([
            this.db.meta('fields').whereIn('table_id', tableIds).orderBy('order_index', 'asc'),
            this.db.meta('relations').whereIn('source_table_id', tableIds).orderBy('created_at', 'asc'),
          ])
        : [[], []];

    return {
      base_id: baseId,
      nodes: tables.map((t: any) => ({
        id: t.id,
        title: t.title,
        table_name: t.table_name,
        fields: fields
          .filter((f: any) => f.table_id === t.id)
          .map((f: any) => ({
            id: f.id,
            title: f.title,
            column_name: f.column_name,
            uidt: f.uidt,
            is_pk: Boolean(f.is_pk),
            is_display_value: Boolean(f.is_display_value),
            is_unique: Boolean(f.is_unique),
          })),
      })),
      edges: relations.map((r: any) => ({
        id: r.id,
        source_table_id: r.source_table_id,
        source_field_id: r.source_field_id,
        target_table_id: r.target_table_id,
        target_field_id: r.target_field_id,
        relation_type: r.relation_type,
        fk_column_name: r.fk_column_name,
        junction_table_name: r.junction_table_name,
      })),
    };
  }

  private inverseType(type: RelationType): RelationType {
    if (type === 'hm') return 'bt';
    if (type === 'bt') return 'hm';
    return type;
  }

  async createRelation(baseId: string, userId: string, dto: CreateRelationDto) {
    await this.basesService.getById(baseId, userId);

    const [sourceTable, targetTable] = await Promise.all([
      this.db.meta('tables').where({ id: dto.source_table_id, base_id: baseId }).first(),
      this.db.meta('tables').where({ id: dto.target_table_id, base_id: baseId }).first(),
    ]);

    if (!sourceTable || !targetTable) {
      throw new NotFoundException('Source or target table not found in this base');
    }

    const relId = generateShortId('rel', 8);
    const sourceFieldId = generateShortId('fld');
    const targetFieldId = generateShortId('fld');

    const srcColName = this.ddl.sanitizeIdentifier(
      `${dto.source_field_title}_${relId.slice(-4)}`,
      'link',
    );
    const tgtTitle = dto.target_field_title?.trim() || sourceTable.title;
    const tgtColName = this.ddl.sanitizeIdentifier(`${tgtTitle}_${relId.slice(-4)}`, 'link');

    let fkColumnName: string | null = null;
    let junctionTableName: string | null = null;

    if (dto.relation_type === 'bt' || dto.relation_type === 'oo') {
      fkColumnName = this.ddl.sanitizeIdentifier(`fk_${targetTable.table_name}_${relId.slice(-4)}`, 'fk');
      await this.ddl.addForeignKeyColumn(
        baseId,
        sourceTable.table_name,
        fkColumnName,
        targetTable.table_name,
        dto.on_delete || 'SET NULL',
        dto.relation_type === 'oo',
      );
    } else if (dto.relation_type === 'hm') {
      fkColumnName = this.ddl.sanitizeIdentifier(`fk_${sourceTable.table_name}_${relId.slice(-4)}`, 'fk');
      await this.ddl.addForeignKeyColumn(
        baseId,
        targetTable.table_name,
        fkColumnName,
        sourceTable.table_name,
        dto.on_delete || 'SET NULL',
        false,
      );
    } else if (dto.relation_type === 'mm') {
      junctionTableName = this.ddl.sanitizeIdentifier(`_nc_m2m_${relId}`, 'm2m');
      await this.ddl.createM2MJunctionTable(
        baseId,
        junctionTableName,
        sourceTable.table_name,
        targetTable.table_name,
      );
    }

    const [srcMaxRow, tgtMaxRow] = await Promise.all([
      this.db.meta('fields').where({ table_id: sourceTable.id }).max<{ max: number | null }>('order_index as max').first(),
      this.db.meta('fields').where({ table_id: targetTable.id }).max<{ max: number | null }>('order_index as max').first(),
    ]);

    // Source LinkToAnotherRecord field
    const [sourceField] = await this.db
      .meta('fields')
      .insert({
        id: sourceFieldId,
        table_id: sourceTable.id,
        column_name: srcColName,
        title: dto.source_field_title.trim(),
        uidt: UITypes.LinkToAnotherRecord,
        dt: 'virtual',
        is_pk: false,
        is_display_value: false,
        is_unique: dto.relation_type === 'oo',
        is_computed: false,
        is_system: false,
        options_json: {
          relationId: relId,
          relationType: dto.relation_type,
          targetTableId: targetTable.id,
          targetFieldId,
          fkColumnName,
          junctionTableName,
          isSourceSide: true,
        },
        order_index: Number(srcMaxRow?.max || 0) + 1,
      })
      .returning('*');

    // Reciprocal LinkToAnotherRecord field on target table
    const [targetField] = await this.db
      .meta('fields')
      .insert({
        id: targetFieldId,
        table_id: targetTable.id,
        column_name: tgtColName,
        title: tgtTitle,
        uidt: UITypes.LinkToAnotherRecord,
        dt: 'virtual',
        is_pk: false,
        is_display_value: false,
        is_unique: dto.relation_type === 'oo',
        is_computed: false,
        is_system: false,
        options_json: {
          relationId: relId,
          relationType: this.inverseType(dto.relation_type),
          targetTableId: sourceTable.id,
          targetFieldId: sourceFieldId,
          fkColumnName,
          junctionTableName,
          isSourceSide: false,
        },
        order_index: Number(tgtMaxRow?.max || 0) + 1,
      })
      .returning('*');

    // Insert relation record
    const [relation] = await this.db
      .meta('relations')
      .insert({
        id: relId,
        source_table_id: sourceTable.id,
        source_field_id: sourceFieldId,
        target_table_id: targetTable.id,
        target_field_id: targetFieldId,
        relation_type: dto.relation_type,
        junction_table_name: junctionTableName,
        fk_column_name: fkColumnName,
        on_delete: dto.on_delete || 'SET NULL',
        limit_view_id: dto.limit_view_id ?? null,
        limit_filter_json: dto.limit_filter_json ?? null,
      })
      .returning('*');

    return {
      relation,
      sourceField,
      targetField,
    };
  }

  async deleteRelation(relationId: string, userId: string) {
    const rel = await this.db.meta('relations').where({ id: relationId }).first();
    if (!rel) throw new NotFoundException('Relation not found');

    const sourceTable = await this.db.meta('tables').where({ id: rel.source_table_id }).first();
    const targetTable = await this.db.meta('tables').where({ id: rel.target_table_id }).first();
    if (sourceTable) {
      await this.basesService.getById(sourceTable.base_id, userId);

      if (rel.relation_type === 'mm' && rel.junction_table_name) {
        await this.ddl.dropM2MJunctionTable(sourceTable.base_id, rel.junction_table_name);
      } else if ((rel.relation_type === 'bt' || rel.relation_type === 'oo') && rel.fk_column_name) {
        await this.ddl.dropPhysicalColumn(sourceTable.base_id, sourceTable.table_name, rel.fk_column_name);
      } else if (rel.relation_type === 'hm' && rel.fk_column_name && targetTable) {
        await this.ddl.dropPhysicalColumn(sourceTable.base_id, targetTable.table_name, rel.fk_column_name);
      }
    }

    await this.db.meta('relations').where({ id: relationId }).del();
    const fieldIds = [rel.source_field_id, rel.target_field_id].filter(Boolean);
    if (fieldIds.length) {
      await this.db.meta('fields').whereIn('id', fieldIds).del();
    }

    return { deleted: true, id: relationId };
  }

  async linkRecords(
    tableId: string,
    rowId: string | number,
    fieldId: string,
    targetRowIds: Array<number | string>,
    userId: string,
  ) {
    const field = await this.db.meta('fields').where({ id: fieldId, table_id: tableId }).first();
    if (!field || field.uidt !== UITypes.LinkToAnotherRecord) {
      throw new BadRequestException('Target field is not a LinkToAnotherRecord field');
    }

    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    await this.basesService.getById(table.base_id, userId);

    const opts = field.options_json || {};
    const rel = await this.db.meta('relations').where({ id: opts.relationId }).first();
    if (!rel) throw new NotFoundException('Relation metadata not found');

    const targetTable = await this.db.meta('tables').where({ id: opts.targetTableId }).first();
    if (!targetTable) throw new NotFoundException('Linked target table not found');

    const schema = this.ddl.projectSchemaName(table.base_id);
    const numRowId = Number(rowId);
    const numTargetIds = targetRowIds.map((id) => Number(id)).filter((n) => !Number.isNaN(n));

    if (rel.relation_type === 'mm' && rel.junction_table_name) {
      for (const tid of numTargetIds) {
        const pair = opts.isSourceSide
          ? { source_id: numRowId, target_id: tid }
          : { source_id: tid, target_id: numRowId };
        await this.db.knex
          .withSchema(schema)
          .table(rel.junction_table_name)
          .insert(pair)
          .onConflict(['source_id', 'target_id'])
          .ignore();
      }
    } else if (
      (rel.relation_type === 'bt' && opts.isSourceSide) ||
      (rel.relation_type === 'oo' && opts.isSourceSide) ||
      (rel.relation_type === 'hm' && !opts.isSourceSide)
    ) {
      // FK sits on current table
      const fkTarget = numTargetIds[0] ?? null;
      await this.db.knex
        .withSchema(schema)
        .table(table.table_name)
        .where({ id: numRowId })
        .update({ [rel.fk_column_name]: fkTarget, updated_at: new Date() });
    } else {
      // FK sits on target table
      if (numTargetIds.length > 0) {
        await this.db.knex
          .withSchema(schema)
          .table(targetTable.table_name)
          .whereIn('id', numTargetIds)
          .update({ [rel.fk_column_name]: numRowId, updated_at: new Date() });
      }
    }

    return { linked: true, rowId: numRowId, targetRowIds: numTargetIds };
  }

  async unlinkRecords(
    tableId: string,
    rowId: string | number,
    fieldId: string,
    targetRowIds: Array<number | string>,
    userId: string,
  ) {
    const field = await this.db.meta('fields').where({ id: fieldId, table_id: tableId }).first();
    if (!field || field.uidt !== UITypes.LinkToAnotherRecord) {
      throw new BadRequestException('Target field is not a LinkToAnotherRecord field');
    }

    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    await this.basesService.getById(table.base_id, userId);

    const opts = field.options_json || {};
    const rel = await this.db.meta('relations').where({ id: opts.relationId }).first();
    if (!rel) throw new NotFoundException('Relation metadata not found');

    const targetTable = await this.db.meta('tables').where({ id: opts.targetTableId }).first();
    const schema = this.ddl.projectSchemaName(table.base_id);
    const numRowId = Number(rowId);
    const numTargetIds = targetRowIds.map((id) => Number(id)).filter((n) => !Number.isNaN(n));

    if (rel.relation_type === 'mm' && rel.junction_table_name) {
      const q = this.db.knex.withSchema(schema).table(rel.junction_table_name);
      if (opts.isSourceSide) {
        await q.where({ source_id: numRowId }).whereIn('target_id', numTargetIds).del();
      } else {
        await q.where({ target_id: numRowId }).whereIn('source_id', numTargetIds).del();
      }
    } else if (
      (rel.relation_type === 'bt' && opts.isSourceSide) ||
      (rel.relation_type === 'oo' && opts.isSourceSide) ||
      (rel.relation_type === 'hm' && !opts.isSourceSide)
    ) {
      await this.db.knex
        .withSchema(schema)
        .table(table.table_name)
        .where({ id: numRowId })
        .update({ [rel.fk_column_name]: null, updated_at: new Date() });
    } else if (targetTable) {
      await this.db.knex
        .withSchema(schema)
        .table(targetTable.table_name)
        .where({ [rel.fk_column_name]: numRowId })
        .whereIn('id', numTargetIds)
        .update({ [rel.fk_column_name]: null, updated_at: new Date() });
    }

    return { unlinked: true, rowId: numRowId, targetRowIds: numTargetIds };
  }
}
