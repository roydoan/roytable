import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  BUILTIN_EXTENSIONS,
  generateShortId,
  type BuiltinExtensionKey,
  type InstalledExtensionDto,
} from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { RecordsService } from '../records/records.service';
import { SecurityService } from '../security/security.service';
import { buildSimplePdfBuffer } from './pdf.util';

@Injectable()
export class ExtensionsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly security: SecurityService,
    private readonly recordsService: RecordsService,
  ) {}

  listCatalog() {
    return BUILTIN_EXTENSIONS;
  }

  async listInstalled(baseId: string, user: AuthenticatedUser): Promise<InstalledExtensionDto[]> {
    await this.security.resolveBaseAccess(baseId, user);
    const allowedKeys = new Set<string>(BUILTIN_EXTENSIONS.map((e) => e.key));
    const rows = await this.db
      .meta('extensions')
      .where({ base_id: baseId, is_installed: true })
      .orderBy('created_at', 'asc');
    return rows.filter((r: any) => allowedKeys.has(r.extension_key));
  }

  async install(
    baseId: string,
    user: AuthenticatedUser,
    dto: { extension_key: string; title?: string; config_json?: Record<string, any> },
  ): Promise<InstalledExtensionDto> {
    await this.security.resolveBaseAccess(baseId, user);
    const catalogItem = BUILTIN_EXTENSIONS.find((e) => e.key === dto.extension_key);
    const title = dto.title?.trim() || catalogItem?.title || dto.extension_key;

    const existing = await this.db
      .meta('extensions')
      .where({ base_id: baseId, extension_key: dto.extension_key })
      .first();

    if (existing) {
      const [u] = await this.db
        .meta('extensions')
        .where({ id: existing.id })
        .update({
          title,
          is_installed: true,
          config_json: dto.config_json ?? existing.config_json,
          updated_at: new Date(),
        })
        .returning('*');
      return u;
    }

    const [created] = await this.db
      .meta('extensions')
      .insert({
        id: generateShortId('ext'),
        base_id: baseId,
        extension_key: dto.extension_key,
        title,
        config_json: dto.config_json || {},
        is_installed: true,
        created_by: user.id,
      })
      .returning('*');
    return created;
  }

  async updateConfig(
    extId: string,
    user: AuthenticatedUser,
    dto: { title?: string; config_json?: Record<string, any>; is_installed?: boolean },
  ): Promise<InstalledExtensionDto> {
    const existing = await this.db.meta('extensions').where({ id: extId }).first();
    if (!existing) throw new NotFoundException('Installed extension not found');
    await this.security.resolveBaseAccess(existing.base_id, user);

    const [updated] = await this.db
      .meta('extensions')
      .where({ id: extId })
      .update({
        title: dto.title ?? existing.title,
        config_json: dto.config_json ?? existing.config_json,
        is_installed: dto.is_installed !== undefined ? Boolean(dto.is_installed) : existing.is_installed,
        updated_at: new Date(),
      })
      .returning('*');
    return updated;
  }

  async uninstall(extId: string, user: AuthenticatedUser) {
    const existing = await this.db.meta('extensions').where({ id: extId }).first();
    if (!existing) throw new NotFoundException('Installed extension not found');
    await this.security.resolveBaseAccess(existing.base_id, user);
    await this.db.meta('extensions').where({ id: extId }).delete();
    return { deleted: true, id: extId };
  }

  // ---- EXECUTE ANY OF THE 7 BUILT-IN EXTENSIONS ----
  async execute(
    baseId: string,
    extensionKey: BuiltinExtensionKey | string,
    user: AuthenticatedUser,
    body: Record<string, any>,
  ) {
    await this.security.resolveBaseAccess(baseId, user);

    switch (extensionKey) {
      case 'csv-upsert':
        return this.runCsvUpsert(baseId, user, body);
      case 'bulk-update':
        return this.runBulkUpdate(baseId, user, body);
      case 'url-preview':
        return this.runUrlPreview(baseId, user, body);
      case 'org-chart':
        return this.runOrgChart(baseId, user, body);
      case 'page-designer':
        return this.runPageDesigner(baseId, user, body);
      default:
        throw new BadRequestException(`Unknown extension key: ${extensionKey}`);
    }
  }

  // 1. CSV Upsert
  private parseCsv(csvText: string): Array<Record<string, string>> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];

    const parseRow = (line: string): string[] => {
      const cells: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') {
            cur += '"';
            i++;
          } else {
            inQuotes = !inQuotes;
          }
        } else if (ch === ',' && !inQuotes) {
          cells.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur.trim());
      return cells;
    };

    const headers = parseRow(lines[0]);
    const rows: Array<Record<string, string>> = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = parseRow(lines[i]);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = vals[idx] ?? '';
      });
      rows.push(obj);
    }
    return rows;
  }

  private async runCsvUpsert(baseId: string, user: AuthenticatedUser, body: Record<string, any>) {
    const { tableId, keyField, csvText, rows: rawRows } = body;
    if (!tableId || !keyField) {
      throw new BadRequestException('csv-upsert requires tableId and keyField');
    }
    const rows: Array<Record<string, any>> = Array.isArray(rawRows)
      ? rawRows
      : this.parseCsv(String(csvText || ''));

    const existingList = await this.recordsService.list(baseId, tableId, user, {
      offset: 0,
      limit: 5000,
    });
    const byKey = new Map<string, any>();
    for (const r of existingList.records || []) {
      const k = r[keyField];
      if (k !== null && k !== undefined && String(k) !== '') {
        byKey.set(String(k).toLowerCase(), r);
      }
    }

    let inserted = 0;
    let updated = 0;
    let skipped = 0;

    for (const row of rows) {
      const keyVal = row[keyField];
      if (keyVal === undefined || keyVal === null || String(keyVal).trim() === '') {
        skipped++;
        continue;
      }
      const match = byKey.get(String(keyVal).toLowerCase());
      if (match) {
        await this.recordsService.update(baseId, tableId, match.id, user, row);
        updated++;
      } else {
        const created = await this.recordsService.create(baseId, tableId, user, row);
        byKey.set(String(keyVal).toLowerCase(), created);
        inserted++;
      }
    }

    return {
      extension: 'csv-upsert',
      tableId,
      keyField,
      total: rows.length,
      inserted,
      updated,
      skipped,
    };
  }

  // 2. Data Exporter (CSV / JSON)
  private async runDataExporter(baseId: string, user: AuthenticatedUser, body: Record<string, any>) {
    const { tableId, format = 'csv', fields: selectedFields } = body;
    if (!tableId) throw new BadRequestException('data-exporter requires tableId');

    const tbl = await this.db.meta('tables').where({ id: tableId, base_id: baseId }).first();
    if (!tbl) throw new NotFoundException('Table not found');

    const list = await this.recordsService.list(baseId, tableId, user, {
      offset: 0,
      limit: 5000,
    });
    const records = list.records || [];

    const allMetaFields = await this.db
      .meta('fields')
      .where({ table_id: tableId })
      .orderBy('order_index', 'asc');
    const colTitles: string[] =
      Array.isArray(selectedFields) && selectedFields.length > 0
        ? selectedFields
        : ['id', ...allMetaFields.map((f: any) => f.title)];

    if (format === 'json') {
      const projected = records.map((r) => {
        const o: Record<string, any> = {};
        for (const c of colTitles) o[c] = r[c];
        return o;
      });
      return {
        extension: 'data-exporter',
        format: 'json',
        filename: `${tbl.table_name}.json`,
        rowCount: projected.length,
        content: JSON.stringify(projected, null, 2),
      };
    }

    const esc = (v: any) => {
      const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csvLines = [colTitles.map(esc).join(',')];
    for (const r of records) {
      csvLines.push(colTitles.map((c) => esc(r[c])).join(','));
    }

    return {
      extension: 'data-exporter',
      format: 'csv',
      filename: `${tbl.table_name}.csv`,
      rowCount: records.length,
      content: csvLines.join('\n'),
    };
  }

  // 3. Bulk Update
  private async runBulkUpdate(baseId: string, user: AuthenticatedUser, body: Record<string, any>) {
    const { tableId, filterField, filterOp = 'eq', filterValue, updates, dryRun = false } = body;
    if (!tableId || !updates || typeof updates !== 'object') {
      throw new BadRequestException('bulk-update requires tableId and updates object');
    }

    const list = await this.recordsService.list(baseId, tableId, user, {
      offset: 0,
      limit: 5000,
    });
    const records = list.records || [];

    const matched = records.filter((r) => {
      if (!filterField) return true;
      const v = r[filterField];
      const s = String(v ?? '').toLowerCase();
      const target = String(filterValue ?? '').toLowerCase();
      switch (filterOp) {
        case 'eq':
          return s === target;
        case 'neq':
          return s !== target;
        case 'contains':
          return s.includes(target);
        case 'gt':
          return Number(v) > Number(filterValue);
        case 'lt':
          return Number(v) < Number(filterValue);
        default:
          return true;
      }
    });

    let updated = 0;
    if (!dryRun) {
      for (const r of matched) {
        await this.recordsService.update(baseId, tableId, r.id, user, updates);
        updated++;
      }
    }

    return {
      extension: 'bulk-update',
      tableId,
      matched: matched.length,
      updated,
      dryRun: Boolean(dryRun),
    };
  }

  // 4. URL Preview
  private async runUrlPreview(baseId: string, user: AuthenticatedUser, body: Record<string, any>) {
    const { tableId, urlField, titleField } = body;
    if (!tableId || !urlField) {
      throw new BadRequestException('url-preview requires tableId and urlField');
    }
    const list = await this.recordsService.list(baseId, tableId, user, { offset: 0, limit: 200 });
    const items = (list.records || [])
      .filter((r) => Boolean(r[urlField]))
      .map((r) => ({
        rowId: r.id,
        title: titleField ? String(r[titleField] ?? `Record #${r.id}`) : `Record #${r.id}`,
        url: String(r[urlField]),
      }));
    return { extension: 'url-preview', count: items.length, items };
  }

  // 5. World Clock
  private runWorldClock(body: Record<string, any>) {
    const zones: Array<{ label: string; timeZone: string }> = Array.isArray(body.zones) && body.zones.length
      ? body.zones
      : [
          { label: 'Ho Chi Minh City', timeZone: 'Asia/Ho_Chi_Minh' },
          { label: 'UTC', timeZone: 'UTC' },
          { label: 'San Francisco', timeZone: 'America/Los_Angeles' },
          { label: 'London', timeZone: 'Europe/London' },
          { label: 'Tokyo', timeZone: 'Asia/Tokyo' },
        ];
    const now = new Date();
    const clocks = zones.map((z) => {
      try {
        const formatted = new Intl.DateTimeFormat('en-GB', {
          timeZone: z.timeZone,
          dateStyle: 'medium',
          timeStyle: 'medium',
        }).format(now);
        return { ...z, formatted, iso: now.toISOString() };
      } catch {
        return { ...z, formatted: now.toUTCString(), iso: now.toISOString() };
      }
    });
    return { extension: 'world-clock', clocks };
  }

  // 6. Org Chart
  private async runOrgChart(baseId: string, user: AuthenticatedUser, body: Record<string, any>) {
    const { tableId, titleField = 'Title', subtitleField, parentField } = body;
    if (!tableId) throw new BadRequestException('org-chart requires tableId');

    const list = await this.recordsService.list(baseId, tableId, user, { offset: 0, limit: 1000 });
    const records = list.records || [];

    type OrgNode = {
      id: string;
      title: string;
      subtitle: string;
      parentKey: string | null;
      children: OrgNode[];
    };

    const nodes: OrgNode[] = records.map((r) => ({
      id: String(r.id),
      title: String(r[titleField] ?? `Record #${r.id}`),
      subtitle: subtitleField ? String(r[subtitleField] ?? '') : '',
      parentKey: parentField && r[parentField] ? String(r[parentField]).trim() : null,
      children: [],
    }));

    const byId = new Map<string, OrgNode>();
    const byTitle = new Map<string, OrgNode>();
    for (const n of nodes) {
      byId.set(n.id, n);
      byTitle.set(n.title.toLowerCase(), n);
    }

    const roots: OrgNode[] = [];
    for (const n of nodes) {
      const parent =
        n.parentKey && (byId.get(n.parentKey) || byTitle.get(n.parentKey.toLowerCase()));
      if (parent && parent.id !== n.id) {
        parent.children.push(n);
      } else {
        roots.push(n);
      }
    }

    const calcDepth = (node: OrgNode, seen = new Set<string>()): number => {
      if (seen.has(node.id)) return 1;
      seen.add(node.id);
      if (node.children.length === 0) return 1;
      return 1 + Math.max(...node.children.map((c) => calcDepth(c, new Set(seen))));
    };
    const maxDepth = roots.length ? Math.max(...roots.map((r) => calcDepth(r))) : 0;

    return {
      extension: 'org-chart',
      totalNodes: nodes.length,
      rootCount: roots.length,
      maxDepth,
      roots,
    };
  }

  // 7. Page Designer (Record-bound template + PDF export)
  private async runPageDesigner(baseId: string, user: AuthenticatedUser, body: Record<string, any>) {
    const {
      tableId,
      rowId,
      templateTitle = 'Record Sheet',
      templateHtml = '<h1>{{ Title }}</h1><p>Record ID: {{ id }}</p>',
      includePdf = true,
    } = body;
    if (!tableId) throw new BadRequestException('page-designer requires tableId');

    let record: Record<string, any> | null = null;
    if (rowId !== undefined && rowId !== null) {
      record = await this.recordsService.getOne(baseId, tableId, rowId, user);
    } else {
      const list = await this.recordsService.list(baseId, tableId, user, { offset: 0, limit: 1 });
      record = list.records?.[0] || {};
    }

    const renderedHtml = String(templateHtml).replace(/\{\{\s*([^}]+)\s*\}\}/g, (_m, key) => {
      const v = record?.[String(key).trim()];
      return v === null || v === undefined ? '' : String(v);
    });

    const plainLines = renderedHtml
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|h1|h2|h3|li|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const pdfBase64 = includePdf
      ? buildSimplePdfBuffer(templateTitle, plainLines).toString('base64')
      : null;

    return {
      extension: 'page-designer',
      recordId: record?.id ?? null,
      renderedHtml,
      pdfBase64,
    };
  }
}
