import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  NOCODOC_SLASH_BLOCKS,
  generateShortId,
  slugify,
  type DocumentCommentDto,
  type DocumentDiffLine,
  type DocumentDto,
  type DocumentRevisionDto,
} from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { SecurityService } from '../security/security.service';
import { buildSimplePdfBuffer } from './pdf.util';

@Injectable()
export class DocsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly security: SecurityService,
  ) {}

  getSlashBlockCatalog() {
    return NOCODOC_SLASH_BLOCKS;
  }

  async listByBase(baseId: string, user: AuthenticatedUser): Promise<DocumentDto[]> {
    const ctx = await this.security.resolveBaseAccess(baseId, user);
    const docs = await this.db
      .meta('documents')
      .where({ base_id: baseId })
      .orderBy('updated_at', 'desc');

    const visible: DocumentDto[] = [];
    for (const d of docs) {
      const perms = await this.security.resolveResourcePermissions(ctx, 'document', d.id);
      if (perms.can_view) visible.push(d);
    }
    return visible;
  }

  async getById(docId: string, user: AuthenticatedUser): Promise<DocumentDto> {
    const doc = await this.db.meta('documents').where({ id: docId }).first();
    if (!doc) throw new NotFoundException('Document not found');
    const ctx = await this.security.resolveBaseAccess(doc.base_id, user);
    const perms = await this.security.resolveResourcePermissions(ctx, 'document', doc.id);
    if (!perms.can_view) throw new NotFoundException('Document not accessible');
    return doc;
  }

  async create(
    baseId: string,
    user: AuthenticatedUser,
    dto: {
      title?: string;
      folder_id?: string | null;
      icon?: string | null;
      cover_url?: string | null;
      font?: string;
      full_width?: boolean;
      content_json?: Record<string, any>;
      content_html?: string;
      createSidebarSection?: boolean;
    },
  ): Promise<DocumentDto> {
    await this.security.resolveBaseAccess(baseId, user);
    const id = generateShortId('doc');
    const title = dto.title?.trim() || 'Untitled Document';
    if (dto.content_json !== undefined) {
      this.assertValidTiptapDoc(dto.content_json);
    }
    const contentJson = dto.content_json || {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: title }] },
        { type: 'paragraph', content: [{ type: 'text', text: 'Type / to insert any of the 45 slash blocks...' }] },
      ],
    };
    const contentHtml = dto.content_html || this.tiptapJsonToHtml(contentJson);

    const [doc] = await this.db
      .meta('documents')
      .insert({
        id,
        base_id: baseId,
        folder_id: dto.folder_id || null,
        title,
        slug: `${slugify(title)}-${id.slice(-4)}`,
        icon: dto.icon || '📄',
        cover_url: dto.cover_url || null,
        font: dto.font || 'default',
        full_width: Boolean(dto.full_width),
        content_json: contentJson,
        content_html: contentHtml,
        updated_by: user.id,
      })
      .returning('*');

    // Create initial revision v1
    await this.db.meta('document_revisions').insert({
      id: generateShortId('drev'),
      doc_id: doc.id,
      version_number: 1,
      title: doc.title,
      content_json: contentJson,
      content_html: contentHtml,
      actor_id: user.id,
    });

    if (dto.createSidebarSection !== false) {
      await this.db
        .meta('sidebar_sections')
        .insert({
          id: generateShortId('sec'),
          base_id: baseId,
          parent_folder_id: dto.folder_id || null,
          entity_type: 'document',
          entity_id: doc.id,
          title: doc.title,
          order_index: 500,
        })
        .catch(() => undefined);
    }

    return doc;
  }

  async update(
    docId: string,
    user: AuthenticatedUser,
    dto: {
      title?: string;
      icon?: string | null;
      cover_url?: string | null;
      font?: string;
      full_width?: boolean;
      content_json?: Record<string, any>;
      content_html?: string;
      createRevision?: boolean;
    },
  ): Promise<DocumentDto> {
    const existing = await this.getById(docId, user);
    if (dto.content_json !== undefined) {
      this.assertValidTiptapDoc(dto.content_json);
    }
    const nextTitle = dto.title !== undefined ? dto.title.trim() || existing.title : existing.title;
    const nextJson = dto.content_json ?? existing.content_json;
    const nextHtml =
      dto.content_html !== undefined
        ? dto.content_html
        : dto.content_json !== undefined
          ? this.tiptapJsonToHtml(dto.content_json)
          : existing.content_html;

    const [updated] = await this.db
      .meta('documents')
      .where({ id: docId })
      .update({
        title: nextTitle,
        icon: dto.icon !== undefined ? dto.icon : existing.icon,
        cover_url: dto.cover_url !== undefined ? dto.cover_url : existing.cover_url,
        font: dto.font ?? existing.font,
        full_width: dto.full_width !== undefined ? Boolean(dto.full_width) : existing.full_width,
        content_json: nextJson,
        content_html: nextHtml,
        updated_by: user.id,
        updated_at: new Date(),
      })
      .returning('*');

    if (dto.title !== undefined) {
      await this.db
        .meta('sidebar_sections')
        .where({ entity_type: 'document', entity_id: docId })
        .update({ title: nextTitle })
        .catch(() => undefined);
    }

    if (dto.createRevision !== false && (dto.content_json !== undefined || dto.content_html !== undefined || dto.title !== undefined)) {
      await this.createRevisionSnapshot(updated, user.id);
    }

    return updated;
  }

  async duplicate(docId: string, user: AuthenticatedUser): Promise<DocumentDto> {
    const src = await this.getById(docId, user);
    return this.create(src.base_id, user, {
      title: `${src.title} (Copy)`,
      folder_id: src.folder_id,
      icon: src.icon,
      cover_url: src.cover_url,
      font: src.font,
      full_width: src.full_width,
      content_json: src.content_json,
      content_html: src.content_html || undefined,
    });
  }

  async remove(docId: string, user: AuthenticatedUser) {
    const existing = await this.getById(docId, user);
    await this.db.meta('documents').where({ id: docId }).delete();
    await this.db
      .meta('sidebar_sections')
      .where({ entity_type: 'document', entity_id: docId })
      .delete()
      .catch(() => undefined);
    return { deleted: true, id: existing.id };
  }

  // ---- REVISIONS, INLINE DIFF & RESTORE ----
  private async createRevisionSnapshot(doc: DocumentDto, actorId: string): Promise<DocumentRevisionDto> {
    const last = await this.db
      .meta('document_revisions')
      .where({ doc_id: doc.id })
      .orderBy('version_number', 'desc')
      .first();
    const versionNumber = Number(last?.version_number || 0) + 1;
    const [rev] = await this.db
      .meta('document_revisions')
      .insert({
        id: generateShortId('drev'),
        doc_id: doc.id,
        version_number: versionNumber,
        title: doc.title,
        content_json: doc.content_json,
        content_html: doc.content_html,
        actor_id: actorId,
      })
      .returning('*');
    return rev;
  }

  async listRevisions(docId: string, user: AuthenticatedUser): Promise<DocumentRevisionDto[]> {
    await this.getById(docId, user);
    const rows = await this.db
      .meta('document_revisions as r')
      .leftJoin('users as u', 'r.actor_id', 'u.id')
      .select('r.*', 'u.display_name as actor_name')
      .where('r.doc_id', docId)
      .orderBy('r.version_number', 'desc');
    return rows;
  }

  async diffRevision(docId: string, revisionId: string, user: AuthenticatedUser) {
    const doc = await this.getById(docId, user);
    const rev = await this.db
      .meta('document_revisions')
      .where({ id: revisionId, doc_id: docId })
      .first();
    if (!rev) throw new NotFoundException('Document revision not found');

    const revText = this.tiptapJsonToMarkdown(rev.content_json, rev.title);
    const curText = this.tiptapJsonToMarkdown(doc.content_json, doc.title);
    const diff = this.computeLineDiff(revText.split('\n'), curText.split('\n'));

    return {
      revision: rev,
      currentVersionTitle: doc.title,
      diff,
    };
  }

  async restoreRevision(docId: string, revisionId: string, user: AuthenticatedUser) {
    await this.getById(docId, user);
    const rev = await this.db
      .meta('document_revisions')
      .where({ id: revisionId, doc_id: docId })
      .first();
    if (!rev) throw new NotFoundException('Document revision not found');

    const [restored] = await this.db
      .meta('documents')
      .where({ id: docId })
      .update({
        title: rev.title,
        content_json: rev.content_json,
        content_html: rev.content_html || this.tiptapJsonToHtml(rev.content_json),
        updated_by: user.id,
        updated_at: new Date(),
      })
      .returning('*');

    const newRev = await this.createRevisionSnapshot(restored, user.id);
    return { document: restored, restoredFromRevisionId: rev.id, newRevision: newRev };
  }

  // ---- DOCUMENT & INLINE COMMENTS ----
  async listComments(docId: string, user: AuthenticatedUser): Promise<DocumentCommentDto[]> {
    await this.getById(docId, user);
    return this.db
      .meta('document_comments as c')
      .leftJoin('users as u', 'c.created_by', 'u.id')
      .select('c.*', 'u.display_name as author_name')
      .where('c.doc_id', docId)
      .orderBy('c.created_at', 'asc');
  }

  async createComment(
    docId: string,
    user: AuthenticatedUser,
    dto: {
      content_text?: string;
      body?: string;
      content_json?: Record<string, any>;
      parent_comment_id?: string | null;
      is_inline?: boolean;
      inline_quote?: string | null;
      selected_text?: string | null;
      inline_anchor_json?: Record<string, any> | null;
    },
  ): Promise<DocumentCommentDto> {
    await this.getById(docId, user);
    const text = String(dto.content_text ?? dto.body ?? '').trim();
    const inlineQuote = dto.inline_quote ?? dto.selected_text ?? null;
    const contentJson =
      dto.content_json && Array.isArray(dto.content_json.content) && dto.content_json.content.length > 0
        ? dto.content_json
        : {
            type: 'doc',
            content: text
              ? text.split(/\r?\n/).map((line) => ({
                  type: 'paragraph',
                  content: line ? [{ type: 'text', text: line }] : [],
                }))
              : [],
          };
    const [cmt] = await this.db
      .meta('document_comments')
      .insert({
        id: generateShortId('dcmt'),
        doc_id: docId,
        parent_comment_id: dto.parent_comment_id || null,
        is_inline: Boolean(dto.is_inline || inlineQuote),
        inline_quote: inlineQuote,
        inline_anchor_json: dto.inline_anchor_json || null,
        content_text: text,
        content_json: contentJson,
        is_resolved: false,
        created_by: user.id,
      })
      .returning('*');

    return { ...cmt, author_name: user.display_name };
  }

  async updateComment(
    commentId: string,
    user: AuthenticatedUser,
    dto: { is_resolved?: boolean; content_text?: string },
  ) {
    const existing = await this.db.meta('document_comments').where({ id: commentId }).first();
    if (!existing) throw new NotFoundException('Comment not found');
    await this.getById(existing.doc_id, user);
    const [updated] = await this.db
      .meta('document_comments')
      .where({ id: commentId })
      .update({
        is_resolved: dto.is_resolved !== undefined ? Boolean(dto.is_resolved) : existing.is_resolved,
        content_text: dto.content_text !== undefined ? dto.content_text : existing.content_text,
        updated_at: new Date(),
      })
      .returning('*');
    return updated;
  }

  async deleteComment(commentId: string, user: AuthenticatedUser) {
    const existing = await this.db.meta('document_comments').where({ id: commentId }).first();
    if (!existing) throw new NotFoundException('Comment not found');
    await this.getById(existing.doc_id, user);
    await this.db.meta('document_comments').where({ id: commentId }).delete();
    return { deleted: true, id: commentId };
  }

  // ---- PUBLIC SHARING ----
  async updateShare(
    docId: string,
    user: AuthenticatedUser,
    dto: { is_public: boolean; share_slug?: string },
  ): Promise<DocumentDto> {
    const doc = await this.getById(docId, user);
    const shareSlug = dto.share_slug?.trim() || doc.share_slug || `${slugify(doc.title)}-${doc.id.slice(-6)}`;
    const [updated] = await this.db
      .meta('documents')
      .where({ id: docId })
      .update({
        is_public: Boolean(dto.is_public),
        share_slug: shareSlug,
        updated_at: new Date(),
      })
      .returning('*');
    return updated;
  }

  async getPublicBySlug(slug: string): Promise<DocumentDto> {
    const doc = await this.db
      .meta('documents')
      .where({ share_slug: slug, is_public: true })
      .first();
    if (!doc) throw new NotFoundException('Public document not found');
    return doc;
  }

  // ---- EXPORT: MARKDOWN, HTML & REAL BINARY PDF ----
  async exportDocument(
    docId: string,
    user: AuthenticatedUser,
    format: 'markdown' | 'html' | 'pdf',
  ): Promise<{ filename: string; mimeType: string; data: Buffer | string }> {
    const doc = await this.getById(docId, user);
    const baseName = slugify(doc.title || 'document');

    if (format === 'markdown') {
      const md = this.tiptapJsonToMarkdown(doc.content_json, doc.title);
      return {
        filename: `${baseName}.md`,
        mimeType: 'text/markdown; charset=utf-8',
        data: md,
      };
    }

    if (format === 'html') {
      const bodyHtml = doc.content_html || this.tiptapJsonToHtml(doc.content_json);
      const fullHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>${this.escapeHtml(doc.title)}</title>
<style>
  body { font-family: Inter, -apple-system, sans-serif; max-width: 772px; margin: 40px auto; padding: 0 24px; color: #111827; line-height: 1.65; }
  pre { background: #f3f4f6; padding: 14px; border-radius: 8px; overflow-x: auto; }
  blockquote { border-left: 3px solid #3366FF; margin: 12px 0; padding: 4px 14px; color: #4b5563; }
  table { border-collapse: collapse; width: 100%; margin: 12px 0; }
  th, td { border: 1px solid #d1d5db; padding: 8px 10px; text-align: left; }
</style>
</head>
<body>
<h1>${this.escapeHtml(doc.title)}</h1>
${bodyHtml}
</body>
</html>`;
      return {
        filename: `${baseName}.html`,
        mimeType: 'text/html; charset=utf-8',
        data: fullHtml,
      };
    }

    // Real binary PDF 1.4 export
    const mdLines = this.tiptapJsonToMarkdown(doc.content_json, doc.title).split('\n');
    const pdfBuf = buildSimplePdfBuffer(doc.title, mdLines);
    return {
      filename: `${baseName}.pdf`,
      mimeType: 'application/pdf',
      data: pdfBuf,
    };
  }

  // ---- HELPERS: TIPTAP JSON SERIALIZERS & LINE DIFF ----
  private escapeHtml(s: string): string {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  private extractText(node: any): string {
    if (!node) return '';
    if (typeof node === 'string') return node;
    if (node.type === 'text') return String(node.text ?? '');
    if (Array.isArray(node.content)) {
      return node.content.map((c: any) => this.extractText(c)).join('');
    }
    return '';
  }

  private tiptapJsonToMarkdown(docJson: any, fallbackTitle?: string): string {
    if (!docJson || !Array.isArray(docJson.content)) {
      return fallbackTitle ? `# ${fallbackTitle}\n` : '';
    }
    const lines: string[] = [];
    for (const node of docJson.content) {
      switch (node.type) {
        case 'heading': {
          const lvl = Math.min(Math.max(Number(node.attrs?.level || 1), 1), 6);
          lines.push(`${'#'.repeat(lvl)} ${this.extractText(node)}`);
          break;
        }
        case 'paragraph':
          lines.push(this.extractText(node));
          break;
        case 'blockquote':
          lines.push(`> ${this.extractText(node)}`);
          break;
        case 'codeBlock': {
          const lang = node.attrs?.language || '';
          lines.push(`\`\`\`${lang}\n${this.extractText(node)}\n\`\`\``);
          break;
        }
        case 'bulletList':
          for (const item of node.content || []) {
            lines.push(`- ${this.extractText(item)}`);
          }
          break;
        case 'orderedList':
          (node.content || []).forEach((item: any, idx: number) => {
            lines.push(`${idx + 1}. ${this.extractText(item)}`);
          });
          break;
        case 'taskList':
          for (const item of node.content || []) {
            const checked = item.attrs?.checked ? 'x' : ' ';
            lines.push(`- [${checked}] ${this.extractText(item)}`);
          }
          break;
        case 'horizontalRule':
          lines.push('---');
          break;
        default: {
          const txt = this.extractText(node);
          if (txt) lines.push(txt);
          break;
        }
      }
    }
    return lines.join('\n').trim() + '\n';
  }

  private assertValidTiptapDoc(contentJson: unknown): void {
    if (
      !contentJson ||
      typeof contentJson !== 'object' ||
      Array.isArray(contentJson) ||
      (contentJson as any).type !== 'doc' ||
      !Array.isArray((contentJson as any).content)
    ) {
      throw new BadRequestException(
        'Invalid content_json: expected a TipTap document object { type: "doc", content: [...] }',
      );
    }
  }

  private tiptapJsonToHtml(docJson: any): string {
    if (!docJson || !Array.isArray(docJson.content)) return '<p></p>';
    const parts: string[] = [];
    for (const node of docJson.content) {
      const txt = this.escapeHtml(this.extractText(node));
      if (node.type === 'heading') {
        const lvl = Math.min(Math.max(Number(node.attrs?.level || 1), 1), 6);
        parts.push(`<h${lvl}>${txt}</h${lvl}>`);
      } else if (node.type === 'blockquote') {
        parts.push(`<blockquote><p>${txt}</p></blockquote>`);
      } else if (node.type === 'codeBlock') {
        parts.push(`<pre><code>${txt}</code></pre>`);
      } else if (node.type === 'bulletList') {
        const lis = (node.content || []).map((i: any) => `<li>${this.escapeHtml(this.extractText(i))}</li>`).join('');
        parts.push(`<ul>${lis}</ul>`);
      } else if (node.type === 'orderedList') {
        const lis = (node.content || []).map((i: any) => `<li>${this.escapeHtml(this.extractText(i))}</li>`).join('');
        parts.push(`<ol>${lis}</ol>`);
      } else if (node.type === 'horizontalRule') {
        parts.push('<hr />');
      } else {
        parts.push(`<p>${txt}</p>`);
      }
    }
    return parts.join('\n');
  }

  private computeLineDiff(oldLines: string[], newLines: string[]): DocumentDiffLine[] {
    const out: DocumentDiffLine[] = [];
    const oldSet = new Set(oldLines);
    const newSet = new Set(newLines);
    let i = 0;
    let j = 0;
    while (i < oldLines.length || j < newLines.length) {
      if (i < oldLines.length && j < newLines.length && oldLines[i] === newLines[j]) {
        out.push({ type: 'same', text: oldLines[i] });
        i++;
        j++;
      } else if (i < oldLines.length && !newSet.has(oldLines[i])) {
        out.push({ type: 'removed', text: oldLines[i] });
        i++;
      } else if (j < newLines.length && !oldSet.has(newLines[j])) {
        out.push({ type: 'added', text: newLines[j] });
        j++;
      } else {
        if (i < oldLines.length) {
          out.push({ type: 'removed', text: oldLines[i] });
          i++;
        }
        if (j < newLines.length) {
          out.push({ type: 'added', text: newLines[j] });
          j++;
        }
      }
    }
    return out;
  }
}
