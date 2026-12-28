/**
 * Pure zero-dependency PDF 1.4 generator for RoyTable Docs & Page Designer PDF exports.
 * Produces a valid multi-line, multi-page PDF document with Helvetica font and accurate xref table.
 */
function escapePdfText(input: string): string {
  // Replace non-ASCII safely for standard Type1 WinAnsi Helvetica while keeping legible Latin characters
  const normalized = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ');
  return normalized.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function wrapLine(line: string, maxChars = 84): string[] {
  if (line.length <= maxChars) return [line];
  const words = line.split(' ');
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars) {
      if (cur) out.push(cur);
      cur = w;
    } else {
      cur = (cur ? cur + ' ' : '') + w;
    }
  }
  if (cur) out.push(cur);
  return out;
}

export function buildSimplePdfBuffer(title: string, lines: string[]): Buffer {
  const wrapped: string[] = [];
  wrapped.push(title);
  wrapped.push('='.repeat(Math.min(title.length || 12, 60)));
  wrapped.push('');
  for (const raw of lines) {
    for (const part of String(raw ?? '').split(/\r?\n/)) {
      wrapped.push(...wrapLine(part, 86));
    }
  }

  const linesPerPage = 46;
  const pages: string[][] = [];
  for (let i = 0; i < wrapped.length; i += linesPerPage) {
    pages.push(wrapped.slice(i, i + linesPerPage));
  }
  if (pages.length === 0) pages.push([title || 'Document']);

  // PDF Objects:
  // 1: Catalog
  // 2: Pages
  // 3: Font (Helvetica)
  // 4..(4 + 2*N - 1): Page + Content Stream pairs
  const objects: string[] = [];
  const pageObjIds: number[] = [];

  for (let p = 0; p < pages.length; p++) {
    const pageObjId = 4 + p * 2;
    pageObjIds.push(pageObjId);
  }

  objects.push(`1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`);
  objects.push(
    `2 0 obj\n<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>\nendobj\n`,
  );
  objects.push(
    `3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`,
  );

  for (let p = 0; p < pages.length; p++) {
    const pageObjId = 4 + p * 2;
    const contentObjId = pageObjId + 1;
    const pageLines = pages[p];

    const streamOps: string[] = ['BT', '/F1 11 Tf', '50 760 Td', '15 TL'];
    for (let i = 0; i < pageLines.length; i++) {
      const txt = escapePdfText(pageLines[i]);
      if (i === 0) {
        streamOps.push(`(${txt}) Tj`);
      } else {
        streamOps.push(`T* (${txt}) Tj`);
      }
    }
    streamOps.push('ET');
    const streamStr = streamOps.join('\n');

    objects.push(
      `${pageObjId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjId} 0 R >>\nendobj\n`,
    );
    objects.push(
      `${contentObjId} 0 obj\n<< /Length ${Buffer.byteLength(streamStr, 'utf8')} >>\nstream\n${streamStr}\nendstream\nendobj\n`,
    );
  }

  const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n', 'utf8')];
  let offset = chunks[0].length;
  const offsets: number[] = [0]; // obj 0 free entry

  for (const obj of objects) {
    offsets.push(offset);
    const buf = Buffer.from(obj, 'utf8');
    chunks.push(buf);
    offset += buf.length;
  }

  const xrefOffset = offset;
  const xrefLines = [`xref`, `0 ${offsets.length}`, `0000000000 65535 f `];
  for (let i = 1; i < offsets.length; i++) {
    xrefLines.push(`${String(offsets[i]).padStart(10, '0')} 00000 n `);
  }
  const trailer = `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  chunks.push(Buffer.from(xrefLines.join('\n') + '\n' + trailer, 'utf8'));

  return Buffer.concat(chunks);
}
