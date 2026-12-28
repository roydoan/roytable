import * as fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { UITypes } from '@nc/shared';

export type PdfOrientation = 'landscape' | 'portrait';

export interface TablePdfColumn {
  title: string;
  uidt: string;
}

export interface TablePdfOptions {
  tableTitle: string;
  fields: TablePdfColumn[];
  records: Array<Record<string, any>>;
  orientation?: PdfOrientation;
}

const FONT_CANDIDATES: Array<{ regular: string; bold: string }> = [
  { regular: 'C:\\Windows\\Fonts\\segoeui.ttf', bold: 'C:\\Windows\\Fonts\\segoeuib.ttf' },
  { regular: 'C:\\Windows\\Fonts\\arial.ttf', bold: 'C:\\Windows\\Fonts\\arialbd.ttf' },
  { regular: 'C:\\Windows\\Fonts\\tahoma.ttf', bold: 'C:\\Windows\\Fonts\\tahomabd.ttf' },
  {
    regular: '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
    bold: '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
  },
  {
    regular: '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
    bold: '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  },
  {
    regular: '/System/Library/Fonts/Supplemental/Arial.ttf',
    bold: '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  },
];

function resolveUnicodeFonts(): { regular: string | null; bold: string | null } {
  for (const pair of FONT_CANDIDATES) {
    if (fs.existsSync(pair.regular)) {
      return {
        regular: pair.regular,
        bold: fs.existsSync(pair.bold) ? pair.bold : pair.regular,
      };
    }
  }
  return { regular: null, bold: null };
}

function formatCellValue(val: any, uidt: string): { text: string; isCheckTrue?: boolean } {
  if (uidt === UITypes.Checkbox) {
    return val ? { text: '✓', isCheckTrue: true } : { text: '' };
  }
  if (val === null || val === undefined || val === '') {
    return { text: '—' };
  }
  if (uidt === UITypes.Date && typeof val === 'string') {
    return { text: val.slice(0, 10) };
  }
  if (Array.isArray(val)) {
    const parts = val
      .map((item) => {
        if (item && typeof item === 'object') {
          return item.title || item.Title || item.name || item.Name || item.label || JSON.stringify(item);
        }
        return String(item ?? '');
      })
      .filter(Boolean);
    return { text: parts.join(', ') || '—' };
  }
  if (typeof val === 'object') {
    const label = val.title || val.Title || val.name || val.Name || val.label || val.email;
    return { text: label ? String(label) : JSON.stringify(val) };
  }
  return { text: String(val) };
}

function columnWeight(uidt: string, idx: number): number {
  if (idx === 0) return 2.8;
  if (uidt === UITypes.Checkbox) return 0.95;
  if (uidt === UITypes.LongText || uidt === UITypes.URL) return 2.2;
  if (uidt === UITypes.Date || uidt === UITypes.DateTime) return 1.55;
  if (uidt === UITypes.SingleSelect || uidt === UITypes.MultiSelect) return 1.65;
  if (uidt === UITypes.Number || uidt === UITypes.Currency || uidt === UITypes.Decimal) return 1.4;
  return 1.6;
}

export async function buildTablePdfBuffer(opts: TablePdfOptions): Promise<Buffer> {
  const orientation: PdfOrientation = opts.orientation === 'portrait' ? 'portrait' : 'landscape';
  const fonts = resolveUnicodeFonts();

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      layout: orientation,
      margin: 28,
      bufferPages: true,
      info: {
        Title: opts.tableTitle || 'RoyTable Export',
        Author: 'RoyTable',
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('error', reject);
    doc.on('end', () => resolve(Buffer.concat(chunks)));

    const regularFont = fonts.regular ? 'RT-Regular' : 'Helvetica';
    const boldFont = fonts.bold ? 'RT-Bold' : 'Helvetica-Bold';
    if (fonts.regular) doc.registerFont('RT-Regular', fonts.regular);
    if (fonts.bold) doc.registerFont('RT-Bold', fonts.bold);

    const marginX = 28;
    const marginTop = 28;
    const footerReserve = 26;
    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const contentW = pageW - marginX * 2;

    const allFields = opts.fields.length > 0 ? opts.fields : [{ title: 'ID', uidt: UITypes.Number }];
    const maxCols = orientation === 'landscape' ? 18 : 10;
    const fields = allFields.slice(0, maxCols);

    // Compute proportional column widths that sum exactly to contentW
    const rowNumW = 24;
    const availW = contentW - rowNumW;
    const weights = fields.map((f, i) => columnWeight(f.uidt, i));
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    const colWidths = weights.map((w) => (w / totalWeight) * availW);

    const fontSize = fields.length > 12 ? 6.8 : fields.length > 8 ? 7.6 : 8.5;
    const headerH = fields.length > 12 ? 26 : 24;
    const rowH = fields.length > 12 ? 20 : 22;

    // Header Banner (Page 1)
    let y = marginTop;
    doc.save();
    doc.rect(marginX, y, 4, 30).fill('#166EE1');
    doc
      .font(boldFont)
      .fontSize(15)
      .fillColor('#111827')
      .text(opts.tableTitle || 'Export', marginX + 12, y - 1, {
        width: contentW - 14,
        ellipsis: true,
        lineBreak: false,
      });

    const exportedAt = new Date().toLocaleString('vi-VN');
    const metaText = `${opts.records.length} bản ghi · ${allFields.length} cột · Xuất lúc ${exportedAt}`;
    doc
      .font(regularFont)
      .fontSize(8.5)
      .fillColor('#6B7280')
      .text(metaText, marginX + 12, y + 18, {
        width: contentW - 14,
        ellipsis: true,
        lineBreak: false,
      });
    doc.restore();
    y += 40;

    const drawHeaderRow = (topY: number) => {
      doc.save();
      doc.rect(marginX, topY, contentW, headerH).fill('#F3F4F6');
      doc.rect(marginX, topY, contentW, headerH).lineWidth(0.75).stroke('#D1D5DB');

      let cx = marginX;
      // Row # header
      doc
        .font(boldFont)
        .fontSize(fontSize)
        .fillColor('#4B5563')
        .text('#', cx + 3, topY + (headerH - fontSize) / 2 - 1, {
          width: rowNumW - 6,
          align: 'center',
          lineBreak: false,
        });
      cx += rowNumW;

      for (let i = 0; i < fields.length; i++) {
        const cw = colWidths[i];
        doc.moveTo(cx, topY).lineTo(cx, topY + headerH).lineWidth(0.5).stroke('#D1D5DB');
        doc
          .font(boldFont)
          .fontSize(fontSize)
          .fillColor('#111827')
          .text(fields[i].title, cx + 3, topY + 4, {
            width: Math.max(10, cw - 6),
            height: headerH - 6,
            align: fields[i].uidt === UITypes.Checkbox ? 'center' : 'left',
            ellipsis: true,
          });
        cx += cw;
      }
      doc.restore();
    };

    drawHeaderRow(y);
    y += headerH;

    // Data rows with zebra striping & clean page breaks
    for (let rIdx = 0; rIdx < opts.records.length; rIdx++) {
      if (y + rowH > pageH - marginTop - footerReserve) {
        doc.addPage({ size: 'A4', layout: orientation, margin: 28 });
        y = marginTop;
        drawHeaderRow(y);
        y += headerH;
      }

      const rec = opts.records[rIdx];
      const bg = rIdx % 2 === 1 ? '#F9FAFB' : '#FFFFFF';

      doc.save();
      doc.rect(marginX, y, contentW, rowH).fill(bg);
      doc
        .moveTo(marginX, y + rowH)
        .lineTo(marginX + contentW, y + rowH)
        .lineWidth(0.45)
        .stroke('#E5E7EB');
      doc
        .moveTo(marginX, y)
        .lineTo(marginX, y + rowH)
        .moveTo(marginX + contentW, y)
        .lineTo(marginX + contentW, y + rowH)
        .lineWidth(0.5)
        .stroke('#D1D5DB');

      let cx = marginX;
      doc
        .font(regularFont)
        .fontSize(fontSize)
        .fillColor('#6B7280')
        .text(String(rIdx + 1), cx + 2, y + (rowH - fontSize) / 2 - 1, {
          width: rowNumW - 4,
          align: 'center',
          lineBreak: false,
        });
      cx += rowNumW;

      for (let cIdx = 0; cIdx < fields.length; cIdx++) {
        const f = fields[cIdx];
        const cw = colWidths[cIdx];
        doc.moveTo(cx, y).lineTo(cx, y + rowH).lineWidth(0.35).stroke('#E5E7EB');

        const { text, isCheckTrue } = formatCellValue(rec[f.title], f.uidt);
        if (isCheckTrue) {
          // Draw crisp vector soft-green checkbox matching RoyTable UI (zero font-glyph dependency)
          const box = 9.5;
          const bx = cx + (cw - box) / 2;
          const by = y + (rowH - box) / 2;
          doc.roundedRect(bx, by, box, box, 2).fillAndStroke('#EBFBF0', '#22C55E');
          doc
            .moveTo(bx + 2.1, by + 4.9)
            .lineTo(bx + 4.0, by + 6.9)
            .lineTo(bx + 7.5, by + 2.7)
            .lineWidth(1.3)
            .lineCap('round')
            .lineJoin('round')
            .stroke('#16A34A');
        } else if (text) {
          const isNumeric = [UITypes.Number, UITypes.Decimal, UITypes.Currency, UITypes.Percent].includes(
            f.uidt as UITypes,
          );
          doc
            .font(regularFont)
            .fontSize(fontSize)
            .fillColor(text === '—' ? '#9CA3AF' : '#1F2937')
            .text(text, cx + 3, y + (rowH - fontSize) / 2 - 1.5, {
              width: Math.max(10, cw - 6),
              height: rowH - 4,
              align: f.uidt === UITypes.Checkbox ? 'center' : isNumeric ? 'right' : 'left',
              ellipsis: true,
              lineBreak: false,
            });
        }
        cx += cw;
      }

      doc.restore();
      y += rowH;
    }

    // Page footers
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(i);
      const fy = doc.page.height - 22;
      doc
        .font(regularFont)
        .fontSize(7.5)
        .fillColor('#9CA3AF')
        .text(`RoyTable · ${opts.tableTitle}`, marginX, fy, {
          width: contentW / 2,
          lineBreak: false,
        });
      doc
        .font(regularFont)
        .fontSize(7.5)
        .fillColor('#9CA3AF')
        .text(`${i + 1} / ${range.count}`, marginX + contentW / 2, fy, {
          width: contentW / 2,
          align: 'right',
          lineBreak: false,
        });
    }

    doc.end();
  });
}
