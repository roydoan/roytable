import { BadRequestException, Injectable } from '@nestjs/common';
import { FIELD_TYPE_MAP, UITypes } from '@nc/shared';
import { DatabaseService } from '../../database/database.service';

const RESERVED_COLS = new Set([
  'id',
  'nc_order',
  'created_at',
  'updated_at',
  'created_by',
  'updated_by',
  'nc_deleted_at',
  '_nc_search_text',
  'user',
  'order',
  'group',
  'table',
  'select',
  'where',
  'from',
  'index',
  'default',
  'primary',
  'references',
]);

@Injectable()
export class DdlService {
  constructor(private readonly db: DatabaseService) {}

  projectSchemaName(baseId: string): string {
    const clean = baseId.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    return `proj_${clean}`.slice(0, 63);
  }

  sanitizeIdentifier(input: string, fallbackPrefix = 'col'): string {
    let clean = input
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

    if (!clean || /^[0-9]/.test(clean)) {
      clean = `${fallbackPrefix}_${clean || 'item'}`;
    }
    if (RESERVED_COLS.has(clean)) {
      clean = `c_${clean}`;
    }
    return clean.slice(0, 56);
  }

  private quoteIdent(ident: string): string {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(ident)) {
      throw new BadRequestException(`Unsafe SQL identifier: ${ident}`);
    }
    return `"${ident}"`;
  }

  sqlTypeForUidt(uidt: UITypes): string {
    const def = FIELD_TYPE_MAP[uidt];
    if (def && !def.isVirtual) {
      return def.sqlType;
    }
    switch (uidt) {
      case UITypes.AutoNumber:
        return 'bigserial';
      case UITypes.Number:
        return 'bigint';
      case UITypes.Year:
      case UITypes.Rating:
        return 'integer';
      case UITypes.Decimal:
      case UITypes.Currency:
      case UITypes.Percent:
      case UITypes.Duration:
        return 'double precision';
      case UITypes.Checkbox:
        return 'boolean';
      case UITypes.Date:
        return 'date';
      case UITypes.Time:
        return 'time';
      case UITypes.DateTime:
        return 'timestamptz';
      case UITypes.UUID:
        return 'uuid';
      case UITypes.MultiSelect:
      case UITypes.Attachment:
      case UITypes.JSON:
      case UITypes.Geometry:
        return 'jsonb';
      default:
        return 'text';
    }
  }

  isVirtualUidt(uidt: UITypes): boolean {
    return Boolean(FIELD_TYPE_MAP[uidt]?.isVirtual);
  }

  async ensureProjectSchema(baseId: string): Promise<string> {
    const schema = this.projectSchemaName(baseId);
    const qSchema = this.quoteIdent(schema);

    await this.db.knex.raw(`CREATE SCHEMA IF NOT EXISTS ${qSchema}`);
    await this.db.knex.raw(`
      CREATE OR REPLACE FUNCTION ${qSchema}.nc_refresh_search_text()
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

    return schema;
  }

  async createPhysicalTable(baseId: string, tableName: string): Promise<void> {
    const schema = await this.ensureProjectSchema(baseId);
    const qSchema = this.quoteIdent(schema);
    const qTable = this.quoteIdent(tableName);
    const idxSearch = this.quoteIdent(`idx_${tableName}_search_trgm`.slice(0, 60));
    const idxOrder = this.quoteIdent(`idx_${tableName}_nc_order`.slice(0, 60));
    const trgName = this.quoteIdent(`trg_${tableName}_search_text`.slice(0, 60));

    await this.db.knex.raw(`
      CREATE TABLE IF NOT EXISTS ${qSchema}.${qTable} (
        id BIGSERIAL PRIMARY KEY,
        nc_order DOUBLE PRECISION NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        created_by VARCHAR(64) NULL,
        updated_by VARCHAR(64) NULL,
        nc_deleted_at TIMESTAMPTZ NULL,
        _nc_search_text TEXT NOT NULL DEFAULT ''
      )
    `);

    await this.db.knex.raw(
      `CREATE INDEX IF NOT EXISTS ${idxSearch} ON ${qSchema}.${qTable} USING gin (_nc_search_text gin_trgm_ops)`,
    );
    await this.db.knex.raw(
      `CREATE INDEX IF NOT EXISTS ${idxOrder} ON ${qSchema}.${qTable} (nc_order) WHERE nc_deleted_at IS NULL`,
    );

    await this.db.knex.raw(`DROP TRIGGER IF EXISTS ${trgName} ON ${qSchema}.${qTable}`);
    await this.db.knex.raw(`
      CREATE TRIGGER ${trgName}
      BEFORE INSERT OR UPDATE ON ${qSchema}.${qTable}
      FOR EACH ROW
      EXECUTE FUNCTION ${qSchema}.nc_refresh_search_text()
    `);
  }

  async renamePhysicalTable(baseId: string, oldName: string, newName: string): Promise<void> {
    const schema = this.projectSchemaName(baseId);
    await this.db.knex.raw(
      `ALTER TABLE ${this.quoteIdent(schema)}.${this.quoteIdent(oldName)} RENAME TO ${this.quoteIdent(newName)}`,
    );
  }

  async dropPhysicalTable(baseId: string, tableName: string): Promise<void> {
    const schema = this.projectSchemaName(baseId);
    await this.db.knex.raw(
      `DROP TABLE IF EXISTS ${this.quoteIdent(schema)}.${this.quoteIdent(tableName)} CASCADE`,
    );
  }

  private uniqueIndexName(tableName: string, columnName: string): string {
    return this.quoteIdent(`uq_${tableName}_${columnName}`.slice(0, 60));
  }

  async addPhysicalColumn(
    baseId: string,
    tableName: string,
    columnName: string,
    uidt: UITypes,
    opts?: { isUnique?: boolean; defaultValue?: any },
  ): Promise<string> {
    if (this.isVirtualUidt(uidt)) {
      return 'virtual';
    }

    const schema = await this.ensureProjectSchema(baseId);
    const qSchema = this.quoteIdent(schema);
    const qTable = this.quoteIdent(tableName);
    const qCol = this.quoteIdent(columnName);
    const sqlType = this.sqlTypeForUidt(uidt);

    let clause = `ALTER TABLE ${qSchema}.${qTable} ADD COLUMN IF NOT EXISTS ${qCol} ${sqlType}`;
    if (uidt === UITypes.UUID) {
      clause += ' DEFAULT gen_random_uuid()';
    } else if (uidt === UITypes.Checkbox && typeof opts?.defaultValue === 'boolean') {
      clause += ` DEFAULT ${opts.defaultValue ? 'TRUE' : 'FALSE'}`;
    } else if (uidt === UITypes.Attachment || uidt === UITypes.MultiSelect) {
      clause += ` DEFAULT '[]'::jsonb`;
    }

    await this.db.knex.raw(clause);

    if (opts?.isUnique) {
      const idx = this.uniqueIndexName(tableName, columnName);
      await this.db.knex.raw(
        `CREATE UNIQUE INDEX IF NOT EXISTS ${idx} ON ${qSchema}.${qTable} (${qCol}) WHERE nc_deleted_at IS NULL AND ${qCol} IS NOT NULL`,
      );
    }

    return sqlType;
  }

  async alterPhysicalColumn(
    baseId: string,
    tableName: string,
    oldColName: string,
    newColName: string,
    uidt: UITypes,
    isUnique: boolean,
    wasUnique: boolean,
  ): Promise<void> {
    if (this.isVirtualUidt(uidt)) return;
    const schema = this.projectSchemaName(baseId);
    const qSchema = this.quoteIdent(schema);
    const qTable = this.quoteIdent(tableName);

    if (wasUnique && (!isUnique || oldColName !== newColName)) {
      const oldIdx = this.uniqueIndexName(tableName, oldColName);
      await this.db.knex.raw(`DROP INDEX IF EXISTS ${qSchema}.${oldIdx}`);
    }

    if (oldColName !== newColName) {
      await this.db.knex.raw(
        `ALTER TABLE ${qSchema}.${qTable} RENAME COLUMN ${this.quoteIdent(oldColName)} TO ${this.quoteIdent(newColName)}`,
      );
    }

    if (isUnique) {
      const newIdx = this.uniqueIndexName(tableName, newColName);
      await this.db.knex.raw(
        `CREATE UNIQUE INDEX IF NOT EXISTS ${newIdx} ON ${qSchema}.${qTable} (${this.quoteIdent(newColName)}) WHERE nc_deleted_at IS NULL AND ${this.quoteIdent(newColName)} IS NOT NULL`,
      );
    }
  }

  async convertPhysicalColumnType(
    baseId: string,
    tableName: string,
    columnName: string,
    fromUidt: UITypes,
    toUidt: UITypes,
  ): Promise<string> {
    if (this.isVirtualUidt(toUidt)) {
      return 'virtual';
    }
    const schema = await this.ensureProjectSchema(baseId);
    const qSchema = this.quoteIdent(schema);
    const qTable = this.quoteIdent(tableName);
    const qCol = this.quoteIdent(columnName);
    const nextSqlType = this.sqlTypeForUidt(toUidt);

    const colInfo = await this.db
      .knex('information_schema.columns')
      .select('data_type', 'udt_name')
      .where({ table_schema: schema, table_name: tableName, column_name: columnName })
      .first();

    if (!colInfo) {
      return this.addPhysicalColumn(baseId, tableName, columnName, toUidt);
    }

    const currentDataType = String(colInfo.data_type || '').toLowerCase();
    const currentUdt = String(colInfo.udt_name || '').toLowerCase();
    const alreadyJsonb = currentDataType === 'jsonb' || currentUdt === 'jsonb';

    // Helper PL/pgSQL functions inside project schema for crash-proof type casts
    await this.db.knex.raw(`
      CREATE OR REPLACE FUNCTION ${qSchema}.nc_safe_to_attachment_jsonb(raw_val text)
      RETURNS jsonb AS $$
      DECLARE
        parsed jsonb;
      BEGIN
        IF raw_val IS NULL OR btrim(raw_val) = '' THEN
          RETURN '[]'::jsonb;
        END IF;
        parsed := raw_val::jsonb;
        IF jsonb_typeof(parsed) = 'array' THEN
          IF jsonb_array_length(parsed) = 0 THEN
            RETURN '[]'::jsonb;
          END IF;
          IF jsonb_typeof(parsed->0) = 'object' AND ((parsed->0)->>'url' IS NOT NULL OR (parsed->0)->>'path' IS NOT NULL OR (parsed->0)->>'title' IS NOT NULL) THEN
            RETURN parsed;
          END IF;
        END IF;
        RETURN '[]'::jsonb;
      EXCEPTION WHEN others THEN
        RETURN '[]'::jsonb;
      END;
      $$ LANGUAGE plpgsql IMMUTABLE;
    `);

    await this.db.knex.raw(`
      CREATE OR REPLACE FUNCTION ${qSchema}.nc_safe_to_multiselect_jsonb(raw_val text)
      RETURNS jsonb AS $$
      DECLARE
        parsed jsonb;
      BEGIN
        IF raw_val IS NULL OR btrim(raw_val) = '' THEN
          RETURN '[]'::jsonb;
        END IF;
        BEGIN
          parsed := raw_val::jsonb;
          IF jsonb_typeof(parsed) = 'array' THEN
            RETURN parsed;
          END IF;
        EXCEPTION WHEN others THEN
          NULL;
        END;
        RETURN to_jsonb(ARRAY(
          SELECT btrim(elem)
          FROM unnest(string_to_array(raw_val, ',')) AS elem
          WHERE btrim(elem) <> ''
        ));
      END;
      $$ LANGUAGE plpgsql IMMUTABLE;
    `);

    await this.db.knex.raw(`
      CREATE OR REPLACE FUNCTION ${qSchema}.nc_safe_to_jsonb(raw_val text)
      RETURNS jsonb AS $$
      BEGIN
        IF raw_val IS NULL OR btrim(raw_val) = '' THEN
          RETURN NULL;
        END IF;
        RETURN raw_val::jsonb;
      EXCEPTION WHEN others THEN
        RETURN NULL;
      END;
      $$ LANGUAGE plpgsql IMMUTABLE;
    `);

    await this.db.knex.raw(
      `ALTER TABLE ${qSchema}.${qTable} ALTER COLUMN ${qCol} DROP DEFAULT`,
    );

    let usingClause = `${qCol}::text`;
    if (toUidt === UITypes.Attachment) {
      usingClause = alreadyJsonb
        ? `CASE WHEN ${qCol} IS NULL THEN '[]'::jsonb WHEN jsonb_typeof(${qCol}) = 'array' AND (jsonb_array_length(${qCol}) = 0 OR (jsonb_typeof(${qCol}->0) = 'object' AND ((${qCol}->0)->>'url' IS NOT NULL OR (${qCol}->0)->>'path' IS NOT NULL OR (${qCol}->0)->>'title' IS NOT NULL))) THEN ${qCol} ELSE '[]'::jsonb END`
        : `${qSchema}.nc_safe_to_attachment_jsonb(${qCol}::text)`;
    } else if (toUidt === UITypes.MultiSelect) {
      usingClause = alreadyJsonb
        ? `CASE WHEN ${qCol} IS NULL THEN '[]'::jsonb WHEN jsonb_typeof(${qCol}) = 'array' THEN ${qCol} ELSE '[]'::jsonb END`
        : `${qSchema}.nc_safe_to_multiselect_jsonb(${qCol}::text)`;
    } else if (nextSqlType === 'jsonb') {
      usingClause = alreadyJsonb ? qCol : `${qSchema}.nc_safe_to_jsonb(${qCol}::text)`;
    } else if (nextSqlType === 'bigint' || nextSqlType === 'integer') {
      usingClause = `CASE WHEN btrim(COALESCE(${qCol}::text, '')) ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN trunc((btrim(${qCol}::text))::numeric)::${nextSqlType} ELSE NULL END`;
    } else if (nextSqlType === 'double precision') {
      usingClause = `CASE WHEN btrim(COALESCE(${qCol}::text, '')) ~ '^-?[0-9]+(\\.[0-9]+)?$' THEN (btrim(${qCol}::text))::double precision ELSE NULL END`;
    } else if (nextSqlType === 'boolean') {
      usingClause = `CASE WHEN lower(btrim(COALESCE(${qCol}::text, ''))) IN ('true','t','1','yes','on') THEN TRUE WHEN lower(btrim(COALESCE(${qCol}::text, ''))) IN ('false','f','0','no','off') THEN FALSE ELSE NULL END`;
    } else if (nextSqlType === 'date') {
      usingClause = `CASE WHEN btrim(COALESCE(${qCol}::text, '')) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN substring(btrim(${qCol}::text) FROM 1 FOR 10)::date ELSE NULL END`;
    } else if (nextSqlType === 'timestamptz') {
      usingClause = `CASE WHEN btrim(COALESCE(${qCol}::text, '')) ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}' THEN (btrim(${qCol}::text))::timestamptz ELSE NULL END`;
    } else if (nextSqlType === 'time') {
      usingClause = `CASE WHEN btrim(COALESCE(${qCol}::text, '')) ~ '^[0-9]{1,2}:[0-9]{2}' THEN (btrim(${qCol}::text))::time ELSE NULL END`;
    } else if (nextSqlType === 'uuid') {
      usingClause = `CASE WHEN btrim(COALESCE(${qCol}::text, '')) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN (btrim(${qCol}::text))::uuid ELSE NULL END`;
    } else if (nextSqlType === 'text') {
      if (fromUidt === UITypes.Attachment && alreadyJsonb) {
        usingClause = `CASE WHEN ${qCol} IS NULL OR jsonb_typeof(${qCol}) <> 'array' OR jsonb_array_length(${qCol}) = 0 THEN NULL ELSE (SELECT string_agg(COALESCE(elem->>'title', elem->>'filename', elem->>'url', ''), ', ') FROM jsonb_array_elements(${qCol}) AS elem) END`;
      } else if (fromUidt === UITypes.MultiSelect && alreadyJsonb) {
        usingClause = `CASE WHEN ${qCol} IS NULL OR jsonb_typeof(${qCol}) <> 'array' OR jsonb_array_length(${qCol}) = 0 THEN NULL ELSE (SELECT string_agg(elem, ', ') FROM jsonb_array_elements_text(${qCol}) AS elem) END`;
      } else {
        usingClause = `${qCol}::text`;
      }
    }

    await this.db.knex.raw(
      `ALTER TABLE ${qSchema}.${qTable} ALTER COLUMN ${qCol} TYPE ${nextSqlType} USING (${usingClause})`,
    );

    if (toUidt === UITypes.Attachment || toUidt === UITypes.MultiSelect) {
      await this.db.knex.raw(
        `ALTER TABLE ${qSchema}.${qTable} ALTER COLUMN ${qCol} SET DEFAULT '[]'::jsonb`,
      );
    } else if (toUidt === UITypes.UUID) {
      await this.db.knex.raw(
        `ALTER TABLE ${qSchema}.${qTable} ALTER COLUMN ${qCol} SET DEFAULT gen_random_uuid()`,
      );
    }

    return nextSqlType;
  }

  async dropPhysicalColumn(baseId: string, tableName: string, columnName: string): Promise<void> {
    const schema = this.projectSchemaName(baseId);
    const qSchema = this.quoteIdent(schema);
    const qTable = this.quoteIdent(tableName);
    const idx = this.uniqueIndexName(tableName, columnName);
    await this.db.knex.raw(`DROP INDEX IF EXISTS ${qSchema}.${idx}`);
    await this.db.knex.raw(
      `ALTER TABLE ${qSchema}.${qTable} DROP COLUMN IF EXISTS ${this.quoteIdent(columnName)} CASCADE`,
    );
  }

  async addForeignKeyColumn(
    baseId: string,
    tableName: string,
    fkColName: string,
    targetTableName: string,
    onDelete = 'SET NULL',
    isUnique = false,
  ): Promise<void> {
    const schema = await this.ensureProjectSchema(baseId);
    const qSchema = this.quoteIdent(schema);
    const qTable = this.quoteIdent(tableName);
    const qFk = this.quoteIdent(fkColName);
    const qTarget = this.quoteIdent(targetTableName);
    const safeOnDelete = ['SET NULL', 'CASCADE', 'RESTRICT'].includes(onDelete.toUpperCase())
      ? onDelete.toUpperCase()
      : 'SET NULL';

    await this.db.knex.raw(
      `ALTER TABLE ${qSchema}.${qTable} ADD COLUMN IF NOT EXISTS ${qFk} BIGINT NULL REFERENCES ${qSchema}.${qTarget}(id) ON DELETE ${safeOnDelete}`,
    );

    const idxName = this.quoteIdent(
      `${isUnique ? 'uq' : 'idx'}_${tableName}_${fkColName}`.slice(0, 60),
    );
    if (isUnique) {
      await this.db.knex.raw(
        `CREATE UNIQUE INDEX IF NOT EXISTS ${idxName} ON ${qSchema}.${qTable} (${qFk}) WHERE nc_deleted_at IS NULL AND ${qFk} IS NOT NULL`,
      );
    } else {
      await this.db.knex.raw(
        `CREATE INDEX IF NOT EXISTS ${idxName} ON ${qSchema}.${qTable} (${qFk})`,
      );
    }
  }

  async createM2MJunctionTable(
    baseId: string,
    junctionTableName: string,
    leftTableName: string,
    rightTableName: string,
  ): Promise<void> {
    const schema = await this.ensureProjectSchema(baseId);
    const qSchema = this.quoteIdent(schema);
    const qJunc = this.quoteIdent(junctionTableName);
    const qLeft = this.quoteIdent(leftTableName);
    const qRight = this.quoteIdent(rightTableName);

    await this.db.knex.raw(`
      CREATE TABLE IF NOT EXISTS ${qSchema}.${qJunc} (
        id BIGSERIAL PRIMARY KEY,
        source_id BIGINT NOT NULL REFERENCES ${qSchema}.${qLeft}(id) ON DELETE CASCADE,
        target_id BIGINT NOT NULL REFERENCES ${qSchema}.${qRight}(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (source_id, target_id)
      )
    `);

    const idxRight = this.quoteIdent(`idx_${junctionTableName}_target`.slice(0, 60));
    await this.db.knex.raw(
      `CREATE INDEX IF NOT EXISTS ${idxRight} ON ${qSchema}.${qJunc} (target_id)`,
    );
  }

  async dropM2MJunctionTable(baseId: string, junctionTableName: string): Promise<void> {
    await this.dropPhysicalTable(baseId, junctionTableName);
  }
}
