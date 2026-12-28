import { Injectable, NotFoundException } from '@nestjs/common';
import { generateShortId, type RevisionChangeItem } from '@nc/shared';
import { DatabaseService } from '../../database/database.service';
import { RealtimeGateway } from '../../realtime/realtime.gateway';
import { BasesService } from '../bases/bases.service';

@Injectable()
export class CollaborationService {
  constructor(
    private readonly db: DatabaseService,
    private readonly basesService: BasesService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async listComments(
    baseId: string,
    tableId: string,
    rowId: string,
    userId: string,
    filter?: { includeResolved?: boolean; fieldId?: string; attachmentId?: string },
  ) {
    await this.basesService.getById(baseId, userId);

    const q = this.db.knex
      .select('c.*', 'u.display_name as author_name', 'u.email as author_email')
      .from('_nc_meta.comments as c')
      .leftJoin('_nc_meta.users as u', 'c.created_by', 'u.id')
      .where({ 'c.base_id': baseId, 'c.table_id': tableId, 'c.row_id': String(rowId) })
      .orderBy('c.is_pinned', 'desc')
      .orderBy('c.created_at', 'asc');

    if (filter?.includeResolved === false) {
      q.andWhere('c.is_resolved', false);
    }
    if (filter?.fieldId) {
      q.andWhere('c.field_id', filter.fieldId);
    }
    if (filter?.attachmentId) {
      q.andWhere('c.attachment_id', filter.attachmentId);
    }

    const rows = await q;
    const ids = rows.map((r: any) => r.id);
    const reactions = ids.length
      ? await this.db.meta('comment_reactions').whereIn('comment_id', ids)
      : [];

    const byId = new Map<string, any>();
    for (const r of rows) {
      byId.set(r.id, {
        ...r,
        reactions: reactions.filter((rx: any) => rx.comment_id === r.id),
        replies: [],
      });
    }

    const roots: any[] = [];
    for (const item of byId.values()) {
      if (item.parent_comment_id && byId.has(item.parent_comment_id)) {
        byId.get(item.parent_comment_id).replies.push(item);
      } else {
        roots.push(item);
      }
    }

    return roots;
  }

  private extractTextFromContent(content: any): string {
    if (!content) return '';
    if (typeof content === 'string') return content;
    if (content.text) return String(content.text);
    if (Array.isArray(content.content)) {
      return content.content.map((c: any) => this.extractTextFromContent(c)).join(' ');
    }
    return '';
  }

  private normalizeCommentContent(dto: {
    content_json?: Record<string, any>;
    body?: string;
    content_text?: string;
  }): Record<string, any> {
    if (
      dto.content_json &&
      Array.isArray(dto.content_json.content) &&
      dto.content_json.content.length > 0
    ) {
      return dto.content_json;
    }
    const rawText = String(dto.body ?? dto.content_text ?? '').trim();
    if (!rawText) {
      return dto.content_json || { type: 'doc', content: [] };
    }
    return {
      type: 'doc',
      content: rawText.split(/\r?\n/).map((line) => ({
        type: 'paragraph',
        content: line ? [{ type: 'text', text: line }] : [],
      })),
    };
  }

  async createComment(
    baseId: string,
    tableId: string,
    rowId: string,
    userId: string,
    dto: {
      content_json?: Record<string, any>;
      body?: string;
      content_text?: string;
      parent_comment_id?: string | null;
      field_id?: string | null;
      attachment_id?: string | null;
      annotation_coords_json?: { x: number; y: number; w?: number; h?: number } | null;
    },
  ) {
    const base = await this.basesService.getById(baseId, userId);
    const normalizedContent = this.normalizeCommentContent(dto);

    const [created] = await this.db
      .meta('comments')
      .insert({
        id: generateShortId('cmt'),
        base_id: baseId,
        entity_type: 'record',
        table_id: tableId,
        row_id: String(rowId),
        field_id: dto.field_id ?? null,
        attachment_id: dto.attachment_id ?? null,
        annotation_coords_json: dto.annotation_coords_json ?? null,
        parent_comment_id: dto.parent_comment_id ?? null,
        content_json: normalizedContent,
        is_resolved: false,
        is_pinned: false,
        created_by: userId,
      })
      .returning('*');

    const author = await this.db.meta('users').where({ id: userId }).first();
    const enriched = {
      ...created,
      author_name: author?.display_name || 'User',
      author_email: author?.email || '',
      reactions: [],
      replies: [],
    };

    // Detect @mentions and generate Notifications
    const plain = this.extractTextFromContent(normalizedContent);
    const mentionMatches = Array.from(plain.matchAll(/@([a-zA-Z0-9._+-]+(?:@[a-zA-Z0-9.-]+)?)/g));
    if (mentionMatches.length > 0) {
      const members = await this.db.knex
        .select('u.id', 'u.email', 'u.display_name')
        .from('_nc_meta.workspace_members as wm')
        .innerJoin('_nc_meta.users as u', 'wm.user_id', 'u.id')
        .where('wm.workspace_id', base.workspace_id);

      const notified = new Set<string>();
      for (const match of mentionMatches) {
        const token = match[1].toLowerCase();
        const target = members.find(
          (m: any) =>
            m.email.toLowerCase() === token ||
            m.email.toLowerCase().startsWith(`${token}@`) ||
            m.display_name.toLowerCase().replace(/\s+/g, '') === token,
        );
        if (target && !notified.has(target.id)) {
          notified.add(target.id);
          await this.createNotification(target.id, base.workspace_id, 'comment_mention', {
            baseId,
            tableId,
            rowId: String(rowId),
            commentId: created.id,
            actorName: enriched.author_name,
            excerpt: plain.slice(0, 140),
          });
        }
      }
    }

    this.realtime.emitCommentEvent(baseId, 'comment:created', enriched);
    return enriched;
  }

  async updateComment(
    commentId: string,
    userId: string,
    dto: {
      content_json?: Record<string, any>;
      is_resolved?: boolean;
      is_pinned?: boolean;
    },
  ) {
    const existing = await this.db.meta('comments').where({ id: commentId }).first();
    if (!existing) throw new NotFoundException('Comment not found');
    await this.basesService.getById(existing.base_id, userId);

    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.content_json !== undefined) patch.content_json = dto.content_json;
    if (dto.is_resolved !== undefined) patch.is_resolved = dto.is_resolved;
    if (dto.is_pinned !== undefined) patch.is_pinned = dto.is_pinned;

    const [updated] = await this.db
      .meta('comments')
      .where({ id: commentId })
      .update(patch)
      .returning('*');

    this.realtime.emitCommentEvent(
      existing.base_id,
      dto.is_resolved !== undefined ? 'comment:resolved' : 'comment:updated',
      updated,
    );
    return updated;
  }

  async deleteComment(commentId: string, userId: string) {
    const existing = await this.db.meta('comments').where({ id: commentId }).first();
    if (!existing) throw new NotFoundException('Comment not found');
    await this.basesService.getById(existing.base_id, userId);
    await this.db.meta('comments').where({ id: commentId }).del();
    return { deleted: true, id: commentId };
  }

  async toggleReaction(commentId: string, userId: string, emoji: string) {
    const existingComment = await this.db.meta('comments').where({ id: commentId }).first();
    if (!existingComment) throw new NotFoundException('Comment not found');
    await this.basesService.getById(existingComment.base_id, userId);

    const exists = await this.db
      .meta('comment_reactions')
      .where({ comment_id: commentId, user_id: userId, emoji })
      .first();

    if (exists) {
      await this.db.meta('comment_reactions').where({ id: exists.id }).del();
      return { added: false, emoji };
    }

    const [created] = await this.db
      .meta('comment_reactions')
      .insert({
        id: generateShortId('rxn'),
        comment_id: commentId,
        user_id: userId,
        emoji,
      })
      .returning('*');

    return { added: true, reaction: created };
  }

  // ---- RECORD REVISION HISTORY ----
  async logRevision(
    baseId: string,
    tableId: string,
    rowId: string | number,
    action: 'create' | 'update' | 'delete',
    changes: RevisionChangeItem[],
    actorId: string | null,
  ) {
    await this.db.meta('record_revisions').insert({
      id: generateShortId('rev'),
      base_id: baseId,
      table_id: tableId,
      row_id: String(rowId),
      action,
      changes_json: JSON.stringify(changes),
      actor_id: actorId,
    });
  }

  async listRevisions(baseId: string, tableId: string, rowId: string, userId: string) {
    await this.basesService.getById(baseId, userId);
    return this.db.knex
      .select('r.*', 'u.display_name as actor_name', 'u.email as actor_email')
      .from('_nc_meta.record_revisions as r')
      .leftJoin('_nc_meta.users as u', 'r.actor_id', 'u.id')
      .where({ 'r.base_id': baseId, 'r.table_id': tableId, 'r.row_id': String(rowId) })
      .orderBy('r.created_at', 'desc')
      .limit(100);
  }

  // ---- NOTIFICATIONS ----
  async createNotification(
    userId: string,
    workspaceId: string | null,
    type: string,
    payload: Record<string, any>,
  ) {
    const [created] = await this.db
      .meta('notifications')
      .insert({
        id: generateShortId('ntf'),
        user_id: userId,
        workspace_id: workspaceId,
        type,
        payload_json: payload,
        is_read: false,
      })
      .returning('*');
    this.realtime.emitNotification(userId, created);
    return created;
  }

  async listNotifications(userId: string, unreadOnly = false) {
    const q = this.db
      .meta('notifications')
      .where({ user_id: userId })
      .orderBy('created_at', 'desc')
      .limit(50);
    if (unreadOnly) q.andWhere({ is_read: false });
    return q;
  }

  async markNotificationRead(id: string, userId: string) {
    await this.db.meta('notifications').where({ id, user_id: userId }).update({ is_read: true });
    return { ok: true, id };
  }

  async markAllNotificationsRead(userId: string) {
    await this.db.meta('notifications').where({ user_id: userId, is_read: false }).update({ is_read: true });
    return { ok: true };
  }
}
