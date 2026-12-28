import type { AttachmentMeta } from '@nc/shared';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function buildClipboardImageFilename(file: File): string {
  const rawName = (file.name || '').trim();
  const isGeneric =
    !rawName ||
    /^image\.\w+$/i.test(rawName) ||
    rawName.toLowerCase() === 'blob' ||
    rawName.toLowerCase() === 'clipboard';
  if (!isGeneric) return rawName;

  const extFromMime = (() => {
    const mime = (file.type || '').toLowerCase();
    if (mime.includes('jpeg') || mime.includes('jpg')) return 'jpg';
    if (mime.includes('webp')) return 'webp';
    if (mime.includes('gif')) return 'gif';
    if (mime.includes('svg')) return 'svg';
    return 'png';
  })();

  const now = new Date();
  const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
  return `screenshot-${stamp}.${extFromMime}`;
}

export function extractClipboardImages(clipboardData: DataTransfer | null | undefined): File[] {
  if (!clipboardData) return [];
  const collected: File[] = [];

  if (clipboardData.items && clipboardData.items.length > 0) {
    for (let i = 0; i < clipboardData.items.length; i++) {
      const item = clipboardData.items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) collected.push(f);
      }
    }
  }

  if (collected.length === 0 && clipboardData.files && clipboardData.files.length > 0) {
    for (let i = 0; i < clipboardData.files.length; i++) {
      const f = clipboardData.files[i];
      if (f && (f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name || ''))) {
        collected.push(f);
      }
    }
  }

  return collected.map((f) => {
    const nextName = buildClipboardImageFilename(f);
    if (nextName === f.name) return f;
    return new File([f], nextName, { type: f.type || 'image/png', lastModified: Date.now() });
  });
}

export async function uploadAttachmentFile(
  file: File,
  apiBase: string,
  token?: string | null,
): Promise<AttachmentMeta> {
  const fd = new FormData();
  fd.append('file', file, file.name || 'attachment.png');
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${apiBase}/api/v1/storage/upload`, {
    method: 'POST',
    headers,
    body: fd,
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(errText || `Upload failed (${res.status})`);
  }
  return (await res.json()) as AttachmentMeta;
}

export function resolveAttachmentUrl(
  rawUrl: string | null | undefined,
  apiBase: string,
): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('http://') || rawUrl.startsWith('https://') || rawUrl.startsWith('data:')) {
    return rawUrl;
  }
  return `${apiBase}${rawUrl}`;
}

export function isImageAttachment(att: Partial<AttachmentMeta> | null | undefined): boolean {
  if (!att) return false;
  const mime = String((att as any).mimetype || (att as any).mimeType || '').toLowerCase();
  const fname = String(att.title || (att as any).filename || '');
  const raw = String(att.thumbnailUrl || att.url || '');
  return (
    mime.startsWith('image/') ||
    /\.(png|jpe?g|gif|webp|svg|avif)$/i.test(fname) ||
    raw.startsWith('data:image/')
  );
}

export function formatFileSize(bytes?: number | null): string {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

export function getAttachmentExtLabel(att: Partial<AttachmentMeta> | null | undefined): string {
  if (!att) return 'FILE';
  const fname = String(att.title || (att as any).filename || '');
  const dotIdx = fname.lastIndexOf('.');
  if (dotIdx !== -1 && dotIdx < fname.length - 1) {
    return fname.slice(dotIdx + 1, dotIdx + 6).toUpperCase();
  }
  const mime = String((att as any).mimetype || (att as any).mimeType || '');
  if (mime.includes('/')) return mime.split('/')[1].slice(0, 5).toUpperCase();
  return 'FILE';
}
