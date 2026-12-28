import {
  BadRequestException,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
} from '@nestjs/common';
import knex, { type Knex } from 'knex';
import {
  generateShortId,
  slugify,
  UITypes,
  type DataSourceDto,
  type ExternalDbConnectionInput,
  type ExternalDbType,
  type ExternalSchemaSyncResult,
  type ExternalSslMode,
} from '@nc/shared';
import { decryptSecret, encryptSecret } from '../../common/crypto.util';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../security/audit.service';
import { SecurityService } from '../security/security.service';

interface StoredExternalConfig {
  type: ExternalDbType;
  host?: string;
  port?: number;
  database?: string;
  schema?: string;
  user?: string;
  password?: string;
  filename?: string;
  sslMode?: ExternalSslMode;
}

interface IntrospectedColumn {
  columnName: string;
  dataType: string;
  isPrimaryKey: boolean;
  isNullable: boolean;
}

interface IntrospectedTable {
  tableName: string;
  schema: string | null;
  pkColumn: string;
  columns: IntrospectedColumn[];
}

@Injectable()
export class ExternalDbService implements OnModuleDestroy {
  private readonly pools = new Map<string, { client: Knex; config: StoredExternalConfig }>();

  constructor(
    private readonly db: DatabaseService,
    private readonly security: SecurityService,
    private readonly audit: AuditService,
  ) {}

  async onModuleDestroy() {
    for (const entry of this.pools.values()) {
      await entry.client.destroy().catch(() => undefined);
    }
    this.pools.clear();
  }

  private buildKnexConfig(cfg: StoredExternalConfig): Knex.Config {
    const sslMode = cfg.sslMode || 'disable';
    const pgSsl =
      sslMode === 'disable'
        ? false
        : sslMode === 'require'
          ? { rejectUnauthorized: false }
          : { rejectUnauthorized: true };

    const normalizedType = (cfg.type as string) === 'postgresql' ? 'pg' : cfg.type;
    switch (normalizedType) {
      case 'pg':
        return {
          client: 'pg',
          connection: {
            host: cfg.host || '127.0.0.1',
            port: Number(cfg.port || 5432),
            database: cfg.database || 'roytable',
            user: cfg.user || 'postgres',
            password: cfg.password || '',
            ssl: pgSsl,
          },
          pool: { min: 0, max: 5 },
        };

      case 'mysql':
        return {
          client: 'mysql2',
          connection: {
            host: cfg.host || '127.0.0.1',
            port: Number(cfg.port || 3306),
            database: cfg.database || '',
            user: cfg.user || 'root',
            password: cfg.password || '',
            ssl: sslMode === 'disable' ? undefined : { rejectUnauthorized: sslMode !== 'require' },
          },
          pool: { min: 0, max: 5 },
        };

      case 'sqlite':
        return {
          client: 'sqlite3',
          connection: {
            filename: cfg.filename || cfg.database || ':memory:',
          },
          useNullAsDefault: true,
        };

      case 'mssql':
        return {
          client: 'mssql',
          connection: {
            server: cfg.host || '127.0.0.1',
            port: Number(cfg.port || 1433),
            database: cfg.database || '',
            user: cfg.user || 'sa',
            password: cfg.password || '',
            options: {
              encrypt: sslMode !== 'disable',
              trustServerCertificate: sslMode === 'require',
            },
          },
          pool: { min: 0, max: 5 },
        };

      default:
        throw new BadRequestException(`Unsupported external database type: ${cfg.type}`);
    }
  }

  private mapSqlTypeToUidt(sqlType: string): UITypes {
    const t = (sqlType || '').toLowerCase();
    if (t.includes('bool')) return UITypes.Checkbox;
    if (t.includes('int') || t.includes('serial')) return UITypes.Number;
    if (t.includes('numeric') || t.includes('decimal') || t.includes('real') || t.includes('double') || t.includes('float')) {
      return UITypes.Decimal;
    }
    if (t.includes('timestamp') || t.includes('datetime')) return UITypes.DateTime;
    if (t === 'date') return UITypes.Date;
    if (t.includes('time')) return UITypes.Time;
    if (t.includes('uuid')) return UITypes.UUID;
    if (t.includes('json')) return UITypes.JSON;
    if (t.includes('text')) return UITypes.LongText;
    return UITypes.SingleLineText;
  }

  private sanitizeDataSource(row: any): DataSourceDto {
    let summary: DataSourceDto['connection_summary'] | undefined;
    if (!row.is_internal && row.config_enc) {
      try {
        const cfg: StoredExternalConfig = JSON.parse(decryptSecret(row.config_enc));
        summary = {
          host: cfg.host,
          port: cfg.port,
          database: cfg.database,
          schema: cfg.schema,
          user: cfg.user,
          filename: cfg.filename,
          sslMode: cfg.sslMode || 'disable',
        };
      } catch {
        summary = undefined;
      }
    }
    return {
      id: row.id,
      base_id: row.base_id,
      alias: row.alias,
      type: row.type,
      is_internal: Boolean(row.is_internal),
      status: row.status,
      last_synced_at: row.last_synced_at ? new Date(row.last_synced_at).toISOString() : null,
      created_at: new Date(row.created_at).toISOString(),
      updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
      connection_summary: summary,
    };
  }

  async testConnection(
    baseId: string,
    user: AuthenticatedUser,
    input: ExternalDbConnectionInput,
  ): Promise<{ ok: boolean; type: ExternalDbType; version: string; latencyMs: number }> {
    await this.security.assertSchemaWrite(baseId, user);
    const start = Date.now();
    let client: Knex | null = null;
    try {
      client = knex(this.buildKnexConfig(input));
      let version = 'connected';
      if (input.type === 'pg') {
        const res = await client.raw('SELECT version() AS v');
        version = String(res.rows?.[0]?.v || 'PostgreSQL').split(',')[0];
      } else if (input.type === 'mysql') {
        const res = await client.raw('SELECT VERSION() AS v');
        version = String(res[0]?.[0]?.v || 'MySQL');
      } else if (input.type === 'sqlite') {
        const res = await client.raw('SELECT sqlite_version() AS v');
        version = `SQLite ${res?.[0]?.v || ''}`.trim();
      } else if (input.type === 'mssql') {
        const res = await client.raw('SELECT @@VERSION AS v');
        version = String(res?.[0]?.v || 'MSSQL').split('\n')[0];
      }
      return {
        ok: true,
        type: input.type,
        version,
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      throw new BadRequestException(
        `Connection test failed (${input.type}): ${err?.message || 'Unable to connect'}`,
      );
    } finally {
      if (client) await client.destroy().catch(() => undefined);
    }
  }

  async listByBase(baseId: string, user: AuthenticatedUser): Promise<DataSourceDto[]> {
    await this.security.resolveBaseAccess(baseId, user);
    const rows = await this.db
      .meta('data_sources')
      .where({ base_id: baseId })
      .orderBy('is_internal', 'desc')
      .orderBy('created_at', 'asc');
    return rows.map((r: any) => this.sanitizeDataSource(r));
  }

  async createDataSource(
    baseId: string,
    user: AuthenticatedUser,
    input: ExternalDbConnectionInput,
  ): Promise<{ dataSource: DataSourceDto; sync: ExternalSchemaSyncResult }> {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    if (!input.alias?.trim()) {
      throw new BadRequestException('Data source alias is required');
    }

    // Verify live connectivity first
    await this.testConnection(baseId, user, input);

    const cfg: StoredExternalConfig = {
      type: input.type,
      host: input.host,
      port: input.port,
      database: input.database,
      schema: input.schema || (input.type === 'pg' ? 'public' : undefined),
      user: input.user,
      password: input.password,
      filename: input.filename,
      sslMode: input.sslMode || 'disable',
    };

    const id = generateShortId('src');
    const [created] = await this.db
      .meta('data_sources')
      .insert({
        id,
        base_id: baseId,
        alias: input.alias.trim(),
        type: input.type,
        is_internal: false,
        config_enc: encryptSecret(JSON.stringify(cfg)),
        status: 'connected',
      })
      .returning('*');

    const sync = await this.syncSchema(baseId, id, user);

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'datasource',
      action: 'datasource.create',
      resourceType: 'data_source',
      resourceId: id,
      metadata: {
        alias: created.alias,
        type: input.type,
        schema: cfg.schema,
        tablesDiscovered: sync.tablesDiscovered,
      },
    });

    const fresh = await this.db.meta('data_sources').where({ id }).first();
    return { dataSource: this.sanitizeDataSource(fresh), sync };
  }

  async getExternalConnection(
    sourceId: string,
  ): Promise<{ client: Knex; config: StoredExternalConfig } | null> {
    const cached = this.pools.get(sourceId);
    if (cached) return cached;

    const row = await this.db.meta('data_sources').where({ id: sourceId }).first();
    if (!row || row.is_internal || !row.config_enc) return null;

    const config: StoredExternalConfig = JSON.parse(decryptSecret(row.config_enc));
    const client = knex(this.buildKnexConfig(config));
    const entry = { client, config };
    this.pools.set(sourceId, entry);
    return entry;
  }

  private async introspectTables(
    client: Knex,
    cfg: StoredExternalConfig,
  ): Promise<IntrospectedTable[]> {
    if (cfg.type === 'pg') {
      const targetSchema = cfg.schema || 'public';
      const tablesRes = await client.raw(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = ? AND table_type = 'BASE TABLE'
         ORDER BY table_name ASC`,
        [targetSchema],
      );
      const tableNames: string[] = (tablesRes.rows || []).map((r: any) => r.table_name);
      const out: IntrospectedTable[] = [];

      for (const tblName of tableNames) {
        const [colsRes, pkRes] = await Promise.all([
          client.raw(
            `SELECT column_name, data_type, is_nullable
             FROM information_schema.columns
             WHERE table_schema = ? AND table_name = ?
             ORDER BY ordinal_position ASC`,
            [targetSchema, tblName],
          ),
          client.raw(
            `SELECT kcu.column_name
             FROM information_schema.table_constraints tc
             JOIN information_schema.key_column_usage kcu
               ON tc.constraint_name = kcu.constraint_name
              AND tc.table_schema = kcu.table_schema
             WHERE tc.constraint_type = 'PRIMARY KEY'
               AND tc.table_schema = ?
               AND tc.table_name = ?`,
            [targetSchema, tblName],
          ),
        ]);

        const pkSet = new Set<string>((pkRes.rows || []).map((r: any) => r.column_name));
        const columns: IntrospectedColumn[] = (colsRes.rows || []).map((c: any) => ({
          columnName: c.column_name,
          dataType: c.data_type,
          isPrimaryKey: pkSet.has(c.column_name),
          isNullable: c.is_nullable === 'YES',
        }));

        const pkColumn =
          Array.from(pkSet)[0] ||
          columns.find((c) => c.columnName === 'id')?.columnName ||
          columns[0]?.columnName ||
          'id';

        out.push({
          tableName: tblName,
          schema: targetSchema,
          pkColumn,
          columns,
        });
      }
      return out;
    }

    if (cfg.type === 'mysql') {
      const dbName = cfg.database || '';
      const [tablesRows] = await client.raw(
        `SELECT TABLE_NAME as table_name FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'`,
        [dbName],
      );
      const out: IntrospectedTable[] = [];
      for (const tr of tablesRows || []) {
        const [colsRows] = await client.raw(
          `SELECT COLUMN_NAME as column_name, DATA_TYPE as data_type, COLUMN_KEY as column_key, IS_NULLABLE as is_nullable
           FROM INFORMATION_SCHEMA.COLUMNS
           WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
           ORDER BY ORDINAL_POSITION ASC`,
          [dbName, tr.table_name],
        );
        const columns: IntrospectedColumn[] = (colsRows || []).map((c: any) => ({
          columnName: c.column_name,
          dataType: c.data_type,
          isPrimaryKey: c.column_key === 'PRI',
          isNullable: c.is_nullable === 'YES',
        }));
        const pkColumn = columns.find((c) => c.isPrimaryKey)?.columnName || columns[0]?.columnName || 'id';
        out.push({ tableName: tr.table_name, schema: dbName || null, pkColumn, columns });
      }
      return out;
    }

    if (cfg.type === 'sqlite') {
      const tblRows = await client.raw(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name ASC`,
      );
      const out: IntrospectedTable[] = [];
      for (const tr of tblRows || []) {
        const colsRows = await client.raw(`PRAGMA table_info("${String(tr.name).replace(/"/g, '""')}")`);
        const columns: IntrospectedColumn[] = (colsRows || []).map((c: any) => ({
          columnName: c.name,
          dataType: c.type || 'text',
          isPrimaryKey: Boolean(c.pk),
          isNullable: !c.notnull,
        }));
        const pkColumn = columns.find((c) => c.isPrimaryKey)?.columnName || columns[0]?.columnName || 'rowid';
        out.push({ tableName: tr.name, schema: null, pkColumn, columns });
      }
      return out;
    }

    // mssql
    const targetSchema = cfg.schema || 'dbo';
    const tablesRes = await client.raw(
      `SELECT TABLE_NAME as table_name FROM INFORMATION_SCHEMA.TABLES
       WHERE TABLE_SCHEMA = ? AND TABLE_TYPE = 'BASE TABLE'`,
      [targetSchema],
    );
    const out: IntrospectedTable[] = [];
    for (const tr of tablesRes || []) {
      const colsRes = await client.raw(
        `SELECT COLUMN_NAME as column_name, DATA_TYPE as data_type, IS_NULLABLE as is_nullable
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
         ORDER BY ORDINAL_POSITION ASC`,
        [targetSchema, tr.table_name],
      );
      const columns: IntrospectedColumn[] = (colsRes || []).map((c: any) => ({
        columnName: c.column_name,
        dataType: c.data_type,
        isPrimaryKey: c.column_name.toLowerCase() === 'id',
        isNullable: c.is_nullable === 'YES',
      }));
      out.push({
        tableName: tr.table_name,
        schema: targetSchema,
        pkColumn: columns.find((c) => c.isPrimaryKey)?.columnName || columns[0]?.columnName || 'id',
        columns,
      });
    }
    return out;
  }

  /**
   * Safe Schema Sync: introspects live external tables/columns and merges into _nc_meta
   * while STRICTLY preserving existing table IDs, field IDs, custom titles/options,
   * primary keys, relations/links, and views.
   */
  async syncSchema(
    baseId: string,
    sourceId: string,
    user: AuthenticatedUser,
  ): Promise<ExternalSchemaSyncResult> {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    const source = await this.db
      .meta('data_sources')
      .where({ id: sourceId, base_id: baseId })
      .first();
    if (!source) throw new NotFoundException('Data source not found');
    if (source.is_internal) {
      throw new BadRequestException('Internal PostgreSQL data source does not require external sync');
    }

    const conn = await this.getExternalConnection(sourceId);
    if (!conn) throw new BadRequestException('External database connection config missing');

    const discovered = await this.introspectTables(conn.client, conn.config);

    let tablesAdded = 0;
    let tablesUpdated = 0;
    let fieldsAdded = 0;
    let fieldsPreserved = 0;

    const existingTables = await this.db
      .meta('tables')
      .where({ base_id: baseId, source_id: sourceId });
    const existingByName = new Map<string, any>(
      existingTables.map((t: any) => [t.table_name, t]),
    );

    const maxOrderRow = await this.db
      .meta('tables')
      .where({ base_id: baseId })
      .max<{ max: number | null }>('order_index as max')
      .first();
    let nextTableOrder = Number(maxOrderRow?.max || 0) + 1;

    for (const extTbl of discovered) {
      let tblRow = existingByName.get(extTbl.tableName);
      if (!tblRow) {
        const tblId = generateShortId('tbl');
        const prettyTitle = extTbl.tableName
          .replace(/_/g, ' ')
          .replace(/\b\w/g, (ch) => ch.toUpperCase());

        const [insertedTbl] = await this.db
          .meta('tables')
          .insert({
            id: tblId,
            base_id: baseId,
            source_id: sourceId,
            table_name: extTbl.tableName,
            external_schema: extTbl.schema,
            pk_column_name: extTbl.pkColumn,
            title: prettyTitle,
            is_m2m_junction: false,
            search_indexed: false,
            order_index: nextTableOrder++,
          })
          .returning('*');
        tblRow = insertedTbl;
        tablesAdded++;

        // Create default Grid View + Sidebar Section
        const viewId = generateShortId('vw');
        await this.db.meta('views').insert({
          id: viewId,
          table_id: tblId,
          title: 'Grid View',
          slug: slugify(`grid-${viewId.slice(-4)}`),
          type: 'grid',
          lock_type: 'collaborative',
          owner_user_id: user.id,
          row_height: 'short',
          expanded_record_mode: 'fields',
          meta_json: {},
          order_index: 1,
        });

        await this.db.meta('sidebar_sections').insert({
          id: generateShortId('sec'),
          base_id: baseId,
          parent_folder_id: null,
          entity_type: 'table',
          entity_id: tblId,
          title: prettyTitle,
          order_index: nextTableOrder,
        });
      } else {
        // Preserve table ID, title, views & relations; only refresh external_schema/pk if needed
        await this.db
          .meta('tables')
          .where({ id: tblRow.id })
          .update({
            external_schema: extTbl.schema,
            pk_column_name: tblRow.pk_column_name || extTbl.pkColumn,
            updated_at: new Date(),
          });
        tablesUpdated++;
      }

      // Sync columns while preserving existing fields (IDs, titles, options, links, PKs!)
      const existingFields = await this.db.meta('fields').where({ table_id: tblRow.id });
      const existingFieldByCol = new Map<string, any>(
        existingFields.map((f: any) => [f.column_name, f]),
      );
      const hasDisplay = existingFields.some((f: any) => f.is_display_value);
      let nextFieldOrder =
        existingFields.reduce((m: number, f: any) => Math.max(m, Number(f.order_index || 0)), 0) + 1;

      const viewsForTable = await this.db.meta('views').where({ table_id: tblRow.id });

      for (let i = 0; i < extTbl.columns.length; i++) {
        const col = extTbl.columns[i];
        const existingField = existingFieldByCol.get(col.columnName);
        if (existingField) {
          // Preserve custom title, uidt, options_json, and PK flag!
          fieldsPreserved++;
          if (col.isPrimaryKey && !existingField.is_pk) {
            await this.db
              .meta('fields')
              .where({ id: existingField.id })
              .update({ is_pk: true, updated_at: new Date() });
          }
          continue;
        }

        const fieldId = generateShortId('fld');
        const uidt = this.mapSqlTypeToUidt(col.dataType);
        const isFirstNonPk = !hasDisplay && !col.isPrimaryKey && fieldsAdded === 0;

        await this.db.meta('fields').insert({
          id: fieldId,
          table_id: tblRow.id,
          column_name: col.columnName,
          title: col.columnName
            .replace(/_/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase()),
          uidt,
          dt: col.dataType,
          is_pk: col.isPrimaryKey,
          is_display_value: isFirstNonPk,
          is_unique: col.isPrimaryKey,
          is_computed: false,
          is_system: false,
          options_json: {},
          order_index: nextFieldOrder++,
        });
        fieldsAdded++;

        if (isFirstNonPk) {
          await this.db
            .meta('tables')
            .where({ id: tblRow.id })
            .update({ display_field_id: fieldId });
        }

        for (const vw of viewsForTable) {
          await this.db.meta('view_fields').insert({
            id: generateShortId('vf'),
            view_id: vw.id,
            field_id: fieldId,
            show: true,
            width: 180,
            is_frozen: false,
            order_index: nextFieldOrder,
            aggregation: 'none',
            form_meta_json: {},
          });
        }
      }
    }

    const syncedTableIds = (
      await this.db.meta('tables').select('id').where({ base_id: baseId, source_id: sourceId })
    ).map((t: any) => t.id);

    const relCountRow = syncedTableIds.length
      ? await this.db
          .meta('relations')
          .whereIn('source_table_id', syncedTableIds)
          .orWhereIn('target_table_id', syncedTableIds)
          .count<{ count: string }>('* as count')
          .first()
      : { count: '0' };

    const syncedAt = new Date();
    await this.db
      .meta('data_sources')
      .where({ id: sourceId })
      .update({ status: 'connected', last_synced_at: syncedAt, updated_at: syncedAt });

    const result: ExternalSchemaSyncResult = {
      sourceId,
      tablesDiscovered: discovered.length,
      tablesAdded,
      tablesUpdated,
      fieldsAdded,
      fieldsPreserved,
      linksPreserved: Number(relCountRow?.count || 0),
      syncedAt: syncedAt.toISOString(),
    };

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'datasource',
      action: 'datasource.sync',
      resourceType: 'data_source',
      resourceId: sourceId,
      metadata: result,
    });

    return result;
  }

  async deleteDataSource(baseId: string, sourceId: string, user: AuthenticatedUser) {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    const source = await this.db
      .meta('data_sources')
      .where({ id: sourceId, base_id: baseId })
      .first();
    if (!source) throw new NotFoundException('Data source not found');
    if (source.is_internal) {
      throw new BadRequestException('Cannot delete the internal primary PostgreSQL data source');
    }

    const cached = this.pools.get(sourceId);
    if (cached) {
      await cached.client.destroy().catch(() => undefined);
      this.pools.delete(sourceId);
    }

    // Remove synced metadata entries only — never drop external DB tables
    const extTables = await this.db
      .meta('tables')
      .select('id')
      .where({ base_id: baseId, source_id: sourceId });
    const extTableIds = extTables.map((t: any) => t.id);
    if (extTableIds.length > 0) {
      await this.db
        .meta('sidebar_sections')
        .where({ base_id: baseId })
        .whereIn('entity_id', extTableIds)
        .del();
      await this.db.meta('tables').whereIn('id', extTableIds).del();
    }

    await this.db.meta('data_sources').where({ id: sourceId }).del();

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'datasource',
      action: 'datasource.delete',
      resourceType: 'data_source',
      resourceId: sourceId,
      metadata: { alias: source.alias },
    });

    return { deleted: true, id: sourceId };
  }
}
