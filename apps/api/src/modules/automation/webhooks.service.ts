import * as crypto from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  generateShortId,
  type WebhookConditionRule,
  type WebhookDto,
  type WebhookEventType,
} from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../security/audit.service';
import { SecurityService } from '../security/security.service';

@Injectable()
export class WebhooksService {
  constructor(
    private readonly db: DatabaseService,
    private readonly security: SecurityService,
    private readonly audit: AuditService,
  ) {}

  async listByTable(tableId: string, user: AuthenticatedUser): Promise<WebhookDto[]> {
    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    await this.security.resolveBaseAccess(table.base_id, user);
    return this.db
      .meta('webhooks')
      .where({ table_id: tableId })
      .orderBy('created_at', 'desc');
  }

  async create(
    tableId: string,
    user: AuthenticatedUser,
    dto: Partial<WebhookDto>,
  ): Promise<WebhookDto> {
    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    const ctx = await this.security.assertSchemaWrite(table.base_id, user, tableId);

    if (!dto.url?.trim()) throw new BadRequestException('Webhook URL is required');

    const [created] = await this.db
      .meta('webhooks')
      .insert({
        id: generateShortId('whk'),
        base_id: table.base_id,
        table_id: tableId,
        view_id: dto.view_id ?? null,
        title: dto.title?.trim() || 'New Webhook',
        event: dto.event || 'after.insert',
        watched_field_ids_json: JSON.stringify(dto.watched_field_ids_json || []),
        condition_json: dto.condition_json || {},
        url: dto.url.trim(),
        method: dto.method || 'POST',
        headers_json: dto.headers_json || {},
        payload_template: dto.payload_template ?? null,
        secret_token: dto.secret_token ?? (dto as any).secret ?? null,
        is_active: dto.is_active ?? true,
        max_retries: Number(dto.max_retries ?? 2),
        created_by: user.id,
      })
      .returning('*');

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId: table.base_id,
      actorId: user.id,
      actorEmail: user.email,
      category: 'schema',
      action: 'webhook.create',
      resourceType: 'webhook',
      resourceId: created.id,
      metadata: { tableId, event: created.event, url: created.url },
    });

    return created;
  }

  async update(webhookId: string, user: AuthenticatedUser, dto: Partial<WebhookDto>) {
    const existing = await this.db.meta('webhooks').where({ id: webhookId }).first();
    if (!existing) throw new NotFoundException('Webhook not found');
    await this.security.assertSchemaWrite(existing.base_id, user, existing.table_id);

    const patch: Record<string, any> = { updated_at: new Date() };
    for (const k of [
      'title',
      'event',
      'view_id',
      'condition_json',
      'url',
      'method',
      'headers_json',
      'payload_template',
      'secret_token',
      'is_active',
      'max_retries',
    ] as const) {
      if (dto[k] !== undefined) patch[k] = dto[k];
    }
    if (dto.secret_token === undefined && (dto as any).secret !== undefined) {
      patch.secret_token = (dto as any).secret;
    }
    if (dto.watched_field_ids_json !== undefined) {
      patch.watched_field_ids_json = JSON.stringify(dto.watched_field_ids_json);
    }

    const [updated] = await this.db
      .meta('webhooks')
      .where({ id: webhookId })
      .update(patch)
      .returning('*');
    return updated;
  }

  async remove(webhookId: string, user: AuthenticatedUser) {
    const existing = await this.db.meta('webhooks').where({ id: webhookId }).first();
    if (!existing) throw new NotFoundException('Webhook not found');
    await this.security.assertSchemaWrite(existing.base_id, user, existing.table_id);
    await this.db.meta('webhooks').where({ id: webhookId }).del();
    return { deleted: true, id: webhookId };
  }

  async listLogs(webhookId: string, user: AuthenticatedUser) {
    const existing = await this.db.meta('webhooks').where({ id: webhookId }).first();
    if (!existing) throw new NotFoundException('Webhook not found');
    await this.security.resolveBaseAccess(existing.base_id, user);
    return this.db
      .meta('webhook_logs')
      .where({ webhook_id: webhookId })
      .orderBy('created_at', 'desc')
      .limit(100);
  }

  async retryLog(logId: string, user: AuthenticatedUser) {
    const log = await this.db.meta('webhook_logs').where({ id: logId }).first();
    if (!log) throw new NotFoundException('Webhook log not found');
    const wh = await this.db.meta('webhooks').where({ id: log.webhook_id }).first();
    if (!wh) throw new NotFoundException('Webhook not found');
    await this.security.assertSchemaWrite(wh.base_id, user, wh.table_id);

    return this.deliverWebhook(
      wh,
      log.event,
      log.row_id,
      log.request_json?.body ?? {},
      Number(log.attempt || 1) + 1,
    );
  }

  private evaluateConditions(
    conditionJson: { logicalOp?: 'and' | 'or'; rules?: WebhookConditionRule[] } | null | undefined,
    record: Record<string, any>,
  ): boolean {
    const rules = conditionJson?.rules || [];
    if (rules.length === 0) return true;

    const evalOne = (r: WebhookConditionRule) => {
      const val = record?.[r.field];
      const str = val === null || val === undefined ? '' : String(val);
      switch (r.op) {
        case 'isBlank':
          return str.trim() === '';
        case 'isNotBlank':
          return str.trim() !== '';
        case 'eq':
          return str.toLowerCase() === String(r.value ?? '').toLowerCase();
        case 'neq':
          return str.toLowerCase() !== String(r.value ?? '').toLowerCase();
        case 'contains':
          return str.toLowerCase().includes(String(r.value ?? '').toLowerCase());
        case 'gt':
          return Number(val) > Number(r.value);
        case 'lt':
          return Number(val) < Number(r.value);
        default:
          return true;
      }
    };

    return conditionJson?.logicalOp === 'or' ? rules.some(evalOne) : rules.every(evalOne);
  }

  private renderTemplate(template: string, context: Record<string, any>): string {
    return template.replace(/\{\{\s*([^}]+)\s*\}\}/g, (_m, expr) => {
      const path = String(expr).trim().split('.');
      let cur: any = context;
      for (const seg of path) {
        if (cur === null || cur === undefined) return '';
        cur = cur[seg];
      }
      if (cur === null || cur === undefined) return '';
      return typeof cur === 'object' ? JSON.stringify(cur) : String(cur);
    });
  }

  private async deliverWebhook(
    wh: any,
    event: string,
    rowId: string | number | null,
    payloadObj: any,
    startAttempt = 1,
  ) {
    const maxAttempts = Math.max(1, Math.min(Number(wh.max_retries ?? 2) + 1, 5));
    let lastLog: any = null;

    for (let attempt = startAttempt; attempt < startAttempt + maxAttempts; attempt++) {
      const start = Date.now();
      const bodyStr =
        typeof payloadObj === 'string' ? payloadObj : JSON.stringify(payloadObj);

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-RoyTable-Event': event,
        'X-RoyTable-Webhook-Id': wh.id,
        ...(wh.headers_json || {}),
      };

      if (wh.secret_token) {
        const sig = crypto
          .createHmac('sha256', String(wh.secret_token))
          .update(bodyStr)
          .digest('hex');
        headers['X-RoyTable-Signature'] = `sha256=${sig}`;
      }

      let statusCode: number | null = null;
      let responseText: string | null = null;
      let errorMessage: string | null = null;
      let success = false;

      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        const resp = await fetch(wh.url, {
          method: wh.method || 'POST',
          headers,
          body: (wh.method || 'POST').toUpperCase() === 'GET' ? undefined : bodyStr,
          signal: controller.signal,
        });
        clearTimeout(timer);
        statusCode = resp.status;
        responseText = (await resp.text()).slice(0, 4000);
        success = resp.ok;
        if (!resp.ok) {
          errorMessage = `HTTP ${resp.status}`;
        }
      } catch (err: any) {
        errorMessage = err?.message || 'Network request failed';
      }

      const [log] = await this.db
        .meta('webhook_logs')
        .insert({
          id: generateShortId('whl'),
          webhook_id: wh.id,
          event,
          row_id: rowId !== null && rowId !== undefined ? String(rowId) : null,
          status_code: statusCode,
          success,
          attempt,
          request_json: {
            url: wh.url,
            method: wh.method || 'POST',
            headers,
            body: typeof payloadObj === 'string' ? payloadObj : payloadObj,
          },
          response_text: responseText,
          error_message: errorMessage,
          duration_ms: Date.now() - start,
        })
        .returning('*');

      lastLog = log;
      if (success) break;
    }

    return lastLog;
  }

  /**
   * Fires all matching active webhooks for a record mutation.
   * Awaited safely or executed in background without crashing the main mutation.
   */
  async fireForRecordEvent(params: {
    baseId: string;
    tableId: string;
    event: WebhookEventType;
    record: Record<string, any>;
    previousRecord?: Record<string, any> | null;
    changedFieldIds?: string[];
  }): Promise<number> {
    const candidates = await this.db
      .meta('webhooks')
      .where({ table_id: params.tableId, is_active: true })
      .catch(() => []);

    if (candidates.length === 0) return 0;

    let fired = 0;
    for (const wh of candidates) {
      const eventMatches =
        wh.event === params.event ||
        (wh.event === 'after.field_change' && params.event === 'after.update') ||
        (wh.event === 'after.view_match' &&
          (params.event === 'after.insert' || params.event === 'after.update'));
      if (!eventMatches) continue;

      // Watched field check for after.field_change
      const watched: string[] = Array.isArray(wh.watched_field_ids_json)
        ? wh.watched_field_ids_json
        : [];
      if (wh.event === 'after.field_change' && watched.length > 0) {
        const changed = new Set(params.changedFieldIds || []);
        if (!watched.some((fid) => changed.has(fid))) continue;
      }

      // Condition evaluation
      if (!this.evaluateConditions(wh.condition_json, params.record)) continue;

      const ctxPayload = {
        event: params.event,
        baseId: params.baseId,
        tableId: params.tableId,
        record: params.record,
        previousRecord: params.previousRecord ?? null,
        timestamp: new Date().toISOString(),
      };

      let finalPayload: any = ctxPayload;
      if (wh.payload_template && wh.payload_template.trim()) {
        const rendered = this.renderTemplate(wh.payload_template, ctxPayload);
        try {
          finalPayload = JSON.parse(rendered);
        } catch {
          finalPayload = { rendered };
        }
      }

      fired++;
      // Fire asynchronously so record API stays crisp, while still delivering promptly
      void this.deliverWebhook(wh, params.event, params.record?.id ?? null, finalPayload).catch(
        () => undefined,
      );
    }

    return fired;
  }
}
