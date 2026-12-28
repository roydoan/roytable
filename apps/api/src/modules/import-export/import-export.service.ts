import { BadRequestException, Injectable } from '@nestjs/common';
import * as XLSX from 'xlsx';
import { UITypes } from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { RecordsService } from '../records/records.service';
import { SecurityService } from '../security/security.service';
import { TablesService } from '../tables/tables.service';
import { buildTablePdfBuffer, type PdfOrientation } from './table-pdf.util';

export type ImportFormat = 'csv' | 'xlsx' | 'json' | 'airtable';
export type ImportMode = 'insert' | 'upsert';
export type ExportFormat = 'csv' | 'xlsx' | 'json' | 'pdf';

@Injectable()
export class ImportExportService {
  constructor(
    private readonly tablesService: TablesService,
    private readonly recordsService: RecordsService,
    private readonly security: SecurityService,
  ) {}

  private inferUidt(values: any[]): UITypes {
    const nonEmpty = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    if (nonEmpty.length === 0) return UITypes.SingleLineText;

    const allBool = nonEmpty.every(
      (v) => typeof v === 'boolean' || ['true', 'false'].includes(String(v).toLowerCase()),
    );
    if (allBool) return UITypes.Checkbox;

    const allInt = nonEmpty.every((v) => /^-?\d+$/.test(String(v).trim()));
    if (allInt) return UITypes.Number;

    const allNum = nonEmpty.every((v) => !Number.isNaN(Number(String(v).trim())));
    if (allNum) return UITypes.Decimal;

    const allEmail = nonEmpty.every((v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v).trim()));
    if (allEmail) return UITypes.Email;

    const allUrl = nonEmpty.every((v) => /^https?:\/\/.+/.test(String(v).trim()));
    if (allUrl) return UITypes.URL;

    const allIsoDate = nonEmpty.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v).trim()));
    if (allIsoDate) return UITypes.Date;

    const hasLong = nonEmpty.some((v) => String(v).length > 160 || String(v).includes('\n'));
    if (hasLong) return UITypes.LongText;

    return UITypes.SingleLineText;
  }

  private parseRows(format: ImportFormat, raw: Buffer | string): Array<Record<string, any>> {
    if (format === 'xlsx') {
      const buf = Buffer.isBuffer(raw) ? raw : Buffer.from(raw, 'base64');
      const wb = XLSX.read(buf, { type: 'buffer' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) return [];
      return XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[firstSheet], { defval: null });
    }

    const text = Buffer.isBuffer(raw) ? raw.toString('utf8') : raw;

    if (format === 'csv') {
      const wb = XLSX.read(text, { type: 'string' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) return [];
      return XLSX.utils.sheet_to_json<Record<string, any>>(wb.Sheets[firstSheet], { defval: null });
    }

    if (format === 'json' || format === 'airtable') {
      let parsed: any;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new BadRequestException('Invalid JSON payload');
      }

      if (format === 'airtable' || (parsed && Array.isArray(parsed.records))) {
        const recs = Array.isArray(parsed.records) ? parsed.records : [];
        return recs.map((r: any) => (r && typeof r.fields === 'object' ? r.fields : r));
      }

      if (Array.isArray(parsed)) return parsed;
      throw new BadRequestException('JSON import expects an array of objects or Airtable { records: [{ fields }] }');
    }

    throw new BadRequestException(`Unsupported import format: ${format}`);
  }

  async importData(
    baseId: string,
    userId: string,
    params: {
      format: ImportFormat;
      tableName?: string;
      tableId?: string;
      mode?: ImportMode;
      keyField?: string;
      content: Buffer | string;
    },
  ) {
    const rows = this.parseRows(params.format, params.content);
    if (rows.length === 0) {
      throw new BadRequestException('No rows found to import');
    }

    let targetTableId = params.tableId;
    let table: any;

    if (params.mode === 'upsert') {
      if (!targetTableId) {
        throw new BadRequestException('Upsert mode requires selecting an existing target table');
      }
      if (!params.keyField?.trim()) {
        throw new BadRequestException('Upsert mode requires a match key field');
      }
      table = await this.tablesService.getById(targetTableId, userId);
      const keyField = params.keyField.trim();
      const existingList = await this.recordsService.list(baseId, targetTableId, userId, {
        offset: 0,
        limit: 5000,
      });
      const byKey = new Map<string, any>();
      for (const r of existingList.records || []) {
        const k = r[keyField];
        if (k !== null && k !== undefined && String(k).trim() !== '') {
          byKey.set(String(k).trim().toLowerCase(), r);
        }
      }

      let insertedCount = 0;
      let updatedCount = 0;
      let skippedCount = 0;

      for (const row of rows) {
        const keyVal = row?.[keyField];
        if (keyVal === undefined || keyVal === null || String(keyVal).trim() === '') {
          skippedCount++;
          continue;
        }
        const match = byKey.get(String(keyVal).trim().toLowerCase());
        if (match) {
          await this.recordsService.update(baseId, targetTableId, match.id, userId, row);
          updatedCount++;
        } else {
          const created = await this.recordsService.create(baseId, targetTableId, userId, row);
          byKey.set(String(keyVal).trim().toLowerCase(), created);
          insertedCount++;
        }
      }

      return {
        tableId: targetTableId,
        tableTitle: table.title,
        mode: 'upsert' as const,
        importedCount: insertedCount + updatedCount,
        insertedCount,
        updatedCount,
        skippedCount,
        fields: table.fields,
      };
    }

    if (targetTableId) {
      table = await this.tablesService.getById(targetTableId, userId);
    } else {
      // Collect all distinct column headers across rows
      const headerSet = new Set<string>();
      for (const r of rows) {
        if (r && typeof r === 'object') {
          Object.keys(r).forEach((k) => {
            if (k && k !== 'id' && !k.startsWith('__EMPTY')) headerSet.add(k);
          });
        }
      }
      const headers = Array.from(headerSet);
      if (headers.length === 0) {
        throw new BadRequestException('Could not detect any columns in imported file');
      }

      const columns = headers.map((h, idx) => ({
        title: h,
        uidt: this.inferUidt(rows.map((r) => r[h])),
        is_display_value: idx === 0,
      }));

      table = await this.tablesService.create(baseId, userId, {
        title: params.tableName?.trim() || `Imported ${params.format.toUpperCase()}`,
        columns,
      });
      targetTableId = table.id;
    }

    const inserted = (await this.recordsService.create(
      baseId,
      targetTableId!,
      userId,
      rows,
    )) as any[];

    return {
      tableId: targetTableId,
      tableTitle: table.title,
      importedCount: inserted.length,
      fields: table.fields,
    };
  }

  async exportTable(
    baseId: string,
    tableId: string,
    userOrId: AuthenticatedUser | string,
    format: ExportFormat,
    orientation: PdfOrientation = 'landscape',
  ): Promise<{ buffer: Buffer; contentType: string; filename: string }> {
    await this.security.assertTableAction(baseId, tableId, userOrId, 'export');
    const table = await this.tablesService.getById(tableId, userOrId);
    const { records } = await this.recordsService.list(baseId, tableId, userOrId, {
      offset: 0,
      limit: 500,
    });

    const fieldTitles = (table.fields || []).map((f: any) => f.title);
    const flatRows = records.map((rec) => {
      const obj: Record<string, any> = { id: rec.id };
      for (const title of fieldTitles) {
        const val = rec[title];
        if (val !== null && val !== undefined && typeof val === 'object') {
          obj[title] = JSON.stringify(val);
        } else {
          obj[title] = val ?? '';
        }
      }
      return obj;
    });

    const safeName = table.table_name || 'export';

    if (format === 'pdf') {
      const pdfBuf = await buildTablePdfBuffer({
        tableTitle: table.title || safeName,
        fields: (table.fields || []).map((f: any) => ({ title: f.title, uidt: f.uidt })),
        records,
        orientation,
      });
      return {
        buffer: pdfBuf,
        contentType: 'application/pdf',
        filename: `${safeName}.pdf`,
      };
    }

    if (format === 'json') {
      return {
        buffer: Buffer.from(JSON.stringify(records, null, 2), 'utf8'),
        contentType: 'application/json; charset=utf-8',
        filename: `${safeName}.json`,
      };
    }

    const ws = XLSX.utils.json_to_sheet(flatRows, {
      header: ['id', ...fieldTitles],
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, table.title.slice(0, 31) || 'Sheet1');

    if (format === 'xlsx') {
      const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
      return {
        buffer: buf,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        filename: `${safeName}.xlsx`,
      };
    }

    const csv = XLSX.utils.sheet_to_csv(ws);
    return {
      buffer: Buffer.from(csv, 'utf8'),
      contentType: 'text/csv; charset=utf-8',
      filename: `${safeName}.csv`,
    };
  }
}
