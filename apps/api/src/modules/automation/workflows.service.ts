import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { Queue, Worker } from 'bullmq';
import * as nodemailer from 'nodemailer';
import {
  ALL_WORKFLOW_NODES,
  generateShortId,
  WORKFLOW_CORE_NODES,
  WORKFLOW_INTEGRATION_NODES,
  WORKFLOW_TRIGGERS,
  type WorkflowDto,
  type WorkflowGraph,
  type WorkflowGraphNode,
  type WorkflowTriggerType,
} from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { resolveOptionalRedis } from '../../common/redis-probe.util';
import { DatabaseService } from '../../database/database.service';
import { RecordsService } from '../records/records.service';
import { AuditService } from '../security/audit.service';
import { SecurityService } from '../security/security.service';
import { ScriptsService } from './scripts.service';

@Injectable()
export class WorkflowsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WorkflowsService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private bullReady = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly security: SecurityService,
    private readonly audit: AuditService,
    private readonly recordsService: RecordsService,
    private readonly scriptsService: ScriptsService,
    private readonly moduleRef: ModuleRef,
  ) {}

  async onModuleInit() {
    try {
      const redisConn = await resolveOptionalRedis();
      if (!redisConn) {
        this.bullReady = false;
        this.logger.log('Redis not running/configured — Workflows using in-memory direct runner (Zero-Docker mode)');
        return;
      }
      const connection = {
        ...redisConn,
        maxRetriesPerRequest: null,
      };
      this.queue = new Queue('nc-workflows', { connection });
      this.worker = new Worker(
        'nc-workflows',
        async (job) => {
          const { runId, actorUserId } = job.data || {};
          if (runId) {
            await this.executeRunById(runId, actorUserId);
          }
        },
        { connection, concurrency: 4 },
      );
      this.worker.on('error', (err) => {
        this.logger.warn(`BullMQ worker error: ${err.message}`);
      });
      this.bullReady = true;
    } catch (err: any) {
      this.logger.warn(`BullMQ init degraded (direct runner active): ${err?.message}`);
      this.bullReady = false;
    }
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
  }

  getNodeCatalog() {
    return {
      triggers: WORKFLOW_TRIGGERS,
      core: WORKFLOW_CORE_NODES,
      integrations: WORKFLOW_INTEGRATION_NODES,
      all: ALL_WORKFLOW_NODES,
    };
  }

  async listByBase(baseId: string, user: AuthenticatedUser): Promise<WorkflowDto[]> {
    await this.security.resolveBaseAccess(baseId, user);
    return this.db
      .meta('workflows')
      .where({ base_id: baseId })
      .orderBy('updated_at', 'desc');
  }

  async getById(workflowId: string, user: AuthenticatedUser): Promise<WorkflowDto> {
    const row = await this.db.meta('workflows').where({ id: workflowId }).first();
    if (!row) throw new NotFoundException('Workflow not found');
    await this.security.resolveBaseAccess(row.base_id, user);
    return row;
  }

  async create(
    baseId: string,
    user: AuthenticatedUser,
    dto: {
      title?: string;
      description?: string;
      draft_graph_json?: WorkflowGraph;
      is_active?: boolean;
      run_as_mode?: string;
      folder_id?: string | null;
    },
  ): Promise<WorkflowDto> {
    const ctx = await this.security.assertSchemaWrite(baseId, user);
    const defaultGraph: WorkflowGraph = dto.draft_graph_json || {
      nodes: [
        {
          id: 'trigger_1',
          type: 'manual',
          label: 'Trigger',
          position: { x: 260, y: 80 },
          config: {},
        },
      ],
      edges: [],
    };

    const [created] = await this.db
      .meta('workflows')
      .insert({
        id: generateShortId('wf'),
        base_id: baseId,
        folder_id: dto.folder_id ?? null,
        title: dto.title?.trim() || 'Untitled Workflow',
        description: dto.description || null,
        is_active: Boolean(dto.is_active),
        run_as_mode: dto.run_as_mode || 'service_account',
        error_notify_users_json: JSON.stringify([]),
        draft_graph_json: defaultGraph,
        published_graph_json: dto.is_active ? defaultGraph : null,
        version: 1,
        created_by: user.id,
      })
      .returning('*');

    await this.audit.log({
      workspaceId: ctx.base.workspace_id,
      baseId,
      actorId: user.id,
      actorEmail: user.email,
      category: 'schema',
      action: 'workflow.create',
      resourceType: 'workflow',
      resourceId: created.id,
      metadata: { title: created.title },
    });

    return created;
  }

  async update(
    workflowId: string,
    user: AuthenticatedUser,
    dto: {
      title?: string;
      description?: string;
      is_active?: boolean;
      run_as_mode?: string;
      error_notify_users_json?: string[];
      draft_graph_json?: WorkflowGraph;
    },
  ): Promise<WorkflowDto> {
    const existing = await this.getById(workflowId, user);
    await this.security.assertSchemaWrite(existing.base_id, user);

    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.is_active !== undefined) patch.is_active = Boolean(dto.is_active);
    if (dto.run_as_mode !== undefined) patch.run_as_mode = dto.run_as_mode;
    if (dto.error_notify_users_json !== undefined) {
      patch.error_notify_users_json = JSON.stringify(dto.error_notify_users_json);
    }
    if (dto.draft_graph_json !== undefined) patch.draft_graph_json = dto.draft_graph_json;

    const [updated] = await this.db
      .meta('workflows')
      .where({ id: workflowId })
      .update(patch)
      .returning('*');
    return updated;
  }

  async publish(workflowId: string, user: AuthenticatedUser): Promise<WorkflowDto> {
    const existing = await this.getById(workflowId, user);
    await this.security.assertSchemaWrite(existing.base_id, user);
    this.assertHasActionStep(existing.draft_graph_json);

    const [updated] = await this.db
      .meta('workflows')
      .where({ id: workflowId })
      .update({
        published_graph_json: existing.draft_graph_json,
        is_active: true,
        version: Number(existing.version || 0) + 1,
        updated_at: new Date(),
      })
      .returning('*');

    // Register repeatable BullMQ cron job if trigger is schedule.cron
    const triggerNode = (updated.published_graph_json?.nodes || []).find(
      (n: WorkflowGraphNode) => n.type === 'schedule.cron',
    );
    if (this.queue && triggerNode?.config?.cron) {
      await this.queue
        .upsertJobScheduler(
          `cron_${workflowId}`,
          { pattern: String(triggerNode.config.cron) },
          { name: `cron:${workflowId}`, data: { workflowId, cronTrigger: true, actorUserId: user.id } },
        )
        .catch(() => undefined);
    }

    return updated;
  }

  async remove(workflowId: string, user: AuthenticatedUser) {
    const existing = await this.getById(workflowId, user);
    await this.security.assertSchemaWrite(existing.base_id, user);
    await this.db.meta('workflows').where({ id: workflowId }).del();
    return { deleted: true, id: workflowId };
  }

  // ---- EXPRESSION INTERPOLATION ({{ $('Step').record.id }}, {{ $item }}, {{ $vars.X }}) ----
  private resolveExpressionPath(expr: string, scope: Record<string, any>): any {
    const trimmed = expr.trim();
    // $('Step Label').foo.bar
    const stepMatch = /^\$\(['"]([^'"]+)['"]\)(?:\.(.+))?$/.exec(trimmed);
    if (stepMatch) {
      const stepKey = stepMatch[1];
      let cur = scope.stepsByLabel?.[stepKey] ?? scope.stepsById?.[stepKey];
      if (!stepMatch[2]) return cur;
      for (const seg of stepMatch[2].split('.')) {
        if (cur === null || cur === undefined) return undefined;
        cur = cur[seg];
      }
      return cur;
    }

    // $item / $item.foo / $index / $vars.KEY / trigger.foo
    const parts = trimmed.split('.');
    let cur: any = scope;
    for (const seg of parts) {
      if (cur === null || cur === undefined) return undefined;
      cur = cur[seg];
    }
    return cur;
  }

  private resolveValue(val: any, scope: Record<string, any>): any {
    if (typeof val === 'string') {
      const exactMatch = /^\{\{\s*([^}]+)\s*\}\}$/.exec(val.trim());
      if (exactMatch) {
        const resolved = this.resolveExpressionPath(exactMatch[1], scope);
        return resolved !== undefined ? resolved : val;
      }
      return val.replace(/\{\{\s*([^}]+)\s*\}\}/g, (_m, inner) => {
        const r = this.resolveExpressionPath(inner, scope);
        if (r === null || r === undefined) return '';
        return typeof r === 'object' ? JSON.stringify(r) : String(r);
      });
    }
    if (Array.isArray(val)) {
      return val.map((item) => this.resolveValue(item, scope));
    }
    if (val && typeof val === 'object') {
      const out: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = this.resolveValue(v, scope);
      }
      return out;
    }
    return val;
  }

  private evaluateCondition(
    left: any,
    op: string,
    right: any,
  ): boolean {
    const lStr = left === null || left === undefined ? '' : String(left);
    const rStr = right === null || right === undefined ? '' : String(right);
    switch (op) {
      case 'eq':
        return lStr.toLowerCase() === rStr.toLowerCase();
      case 'neq':
        return lStr.toLowerCase() !== rStr.toLowerCase();
      case 'contains':
        return lStr.toLowerCase().includes(rStr.toLowerCase());
      case 'gt':
        return Number(left) > Number(right);
      case 'gte':
        return Number(left) >= Number(right);
      case 'lt':
        return Number(left) < Number(right);
      case 'lte':
        return Number(left) <= Number(right);
      case 'isBlank':
        return lStr.trim() === '';
      case 'isNotBlank':
        return lStr.trim() !== '';
      default:
        return Boolean(left);
    }
  }

  private async resolveActor(baseId: string, actorUserId?: string): Promise<AuthenticatedUser> {
    const base = await this.db.meta('bases').where({ id: baseId }).first();
    const uid = actorUserId || base?.created_by;
    const u = uid ? await this.db.meta('users').where({ id: uid }).first() : null;
    return {
      id: u?.id || uid || 'system',
      email: u?.email || 'automation@local.erp',
      display_name: u?.display_name || 'Workflow Service Account',
      is_super_admin: Boolean(u?.is_super_admin),
      authType: 'jwt',
    };
  }

  // ---- SINGLE NODE EXECUTION (Used by both DAG runner and Test Step!) ----
  async executeSingleNode(
    baseId: string,
    node: WorkflowGraphNode,
    scope: Record<string, any>,
    actor: AuthenticatedUser,
  ): Promise<{ output: any; branch?: string; items?: any[] }> {
    const cfg = this.resolveValue(node.config || {}, scope);

    // Trigger nodes simply pass through trigger payload
    if (WORKFLOW_TRIGGERS.some((t) => t.type === node.type)) {
      return { output: scope.trigger || {} };
    }

    switch (node.type) {
      case 'record.create': {
        if (!cfg.tableId) throw new BadRequestException('Create record node requires tableId');
        const created = await this.recordsService.create(baseId, cfg.tableId, actor, cfg.fields || {});
        return { output: { record: created } };
      }

      case 'record.update': {
        if (!cfg.tableId || !cfg.rowId) {
          throw new BadRequestException('Update record node requires tableId and rowId');
        }
        const updated = await this.recordsService.update(
          baseId,
          cfg.tableId,
          cfg.rowId,
          actor,
          cfg.fields || {},
        );
        return { output: { record: updated } };
      }

      case 'record.find': {
        if (!cfg.tableId) throw new BadRequestException('Find record node requires tableId');
        const res = await this.recordsService.list(baseId, cfg.tableId, actor, {
          offset: 0,
          limit: 500,
          search: cfg.search,
        });
        const match = cfg.matchField
          ? res.records.find((r) =>
              this.evaluateCondition(r[cfg.matchField], cfg.matchOp || 'eq', cfg.matchValue),
            )
          : res.records[0];
        return { output: { record: match || null, found: Boolean(match) } };
      }

      case 'record.list': {
        if (!cfg.tableId) throw new BadRequestException('List records node requires tableId');
        const res = await this.recordsService.list(baseId, cfg.tableId, actor, {
          offset: 0,
          limit: Number(cfg.limit || 100),
          search: cfg.search,
        });
        return { output: { records: res.records, count: res.records.length } };
      }

      case 'record.delete': {
        if (!cfg.tableId || !cfg.rowId) {
          throw new BadRequestException('Delete record node requires tableId and rowId');
        }
        const del = await this.recordsService.softDelete(baseId, cfg.tableId, cfg.rowId, actor);
        return { output: del };
      }

      case 'workflow.run': {
        if (!cfg.workflowId) throw new BadRequestException('Run workflow node requires workflowId');
        const subRun = await this.triggerWorkflowSync(
          cfg.workflowId,
          actor,
          cfg.payload || {},
          'workflow.called',
          false,
        );
        return { output: { runId: subRun.id, status: subRun.status, response: subRun.response_json } };
      }

      case 'logic.if_else': {
        const conds: Array<{ left: any; op: string; right: any }> = Array.isArray(cfg.conditions)
          ? cfg.conditions
          : [{ left: cfg.left, op: cfg.op || 'eq', right: cfg.right }];
        const passed =
          cfg.logicalOp === 'or'
            ? conds.some((c) => this.evaluateCondition(c.left, c.op, c.right))
            : conds.every((c) => this.evaluateCondition(c.left, c.op, c.right));
        return {
          output: { matched: passed, branch: passed ? 'true' : 'false' },
          branch: passed ? 'true' : 'false',
        };
      }

      case 'logic.iterate': {
        const rawList = cfg.items;
        let items: any[] = [];
        if (Array.isArray(rawList)) items = rawList;
        else if (typeof rawList === 'string') {
          try {
            const parsed = JSON.parse(rawList);
            items = Array.isArray(parsed) ? parsed : [parsed];
          } catch {
            items = rawList.split(',').map((s) => s.trim()).filter(Boolean);
          }
        }
        return { output: { count: items.length, items }, items };
      }

      case 'logic.delay': {
        const ms = Math.min(Math.max(Number(cfg.delayMs ?? Number(cfg.seconds || 0) * 1000), 0), 5000);
        if (ms > 0) await new Promise((r) => setTimeout(r, ms));
        return { output: { delayedMs: ms } };
      }

      case 'logic.wait_until': {
        const target = cfg.until ? new Date(cfg.until).getTime() : Date.now();
        const waitMs = Math.min(Math.max(target - Date.now(), 0), 5000);
        if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
        return { output: { waitedMs: waitMs, until: cfg.until || null } };
      }

      case 'logic.respond': {
        const payload = cfg.body ?? cfg.payload ?? cfg;
        return { output: { response: payload } };
      }

      case 'email.send':
      case 'email.smtp':
      case 'gmail.send_email':
      case 'outlook.send_email': {
        const to = cfg.to || 'ops@local.erp';
        const subject = cfg.subject || 'Workflow Notification';
        const text = cfg.body || cfg.text || '';
        if (cfg.smtpHost || process.env.SMTP_HOST) {
          const transporter = nodemailer.createTransport({
            host: cfg.smtpHost || process.env.SMTP_HOST,
            port: Number(cfg.smtpPort || process.env.SMTP_PORT || 587),
            secure: Boolean(cfg.smtpSecure),
            auth:
              cfg.smtpUser || process.env.SMTP_USER
                ? {
                    user: cfg.smtpUser || process.env.SMTP_USER,
                    pass: cfg.smtpPass || process.env.SMTP_PASS || '',
                  }
                : undefined,
          });
          const info = await transporter.sendMail({
            from: cfg.from || process.env.SMTP_FROM || 'roytable@local.erp',
            to,
            subject,
            text,
          });
          return { output: { sent: true, mode: 'smtp', messageId: info.messageId, to, subject } };
        }
        return { output: { sent: true, mode: 'logged_local', to, subject, text } };
      }

      case 'http.request': {
        if (!cfg.url) throw new BadRequestException('HTTP Request node requires url');
        const method = String(cfg.method || 'GET').toUpperCase();
        const headers: Record<string, string> = { ...(cfg.headers || {}) };
        let body: string | undefined;
        if (method !== 'GET' && method !== 'HEAD' && cfg.body !== undefined) {
          body = typeof cfg.body === 'string' ? cfg.body : JSON.stringify(cfg.body);
          if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
        }
        const resp = await fetch(String(cfg.url), { method, headers, body });
        const text = await resp.text();
        let json: any = null;
        try {
          json = JSON.parse(text);
        } catch {
          json = null;
        }
        return {
          output: {
            status: resp.status,
            ok: resp.ok,
            body: json ?? text,
          },
        };
      }

      case 'script.run': {
        const { result } = await this.scriptsService.runScript(baseId, actor, {
          scriptId: cfg.scriptId,
          code: cfg.code,
          tableId: cfg.tableId,
          recordId: cfg.recordId,
          inputs: cfg.inputs || scope.trigger || {},
          timeoutMs: cfg.timeoutMs ? Number(cfg.timeoutMs) : 5000,
        });
        if (!result.ok) {
          throw new Error(result.error || 'Workflow script execution failed');
        }
        return {
          output: {
            returnValue: result.returnValue,
            outputs: result.outputs,
            outputVars: result.outputVars || {},
            ...(result.outputVars || {}),
            logs: result.logs,
            durationMs: result.durationMs,
          },
        };
      }

      case 'ai_prompt':
      case 'ai.generate': {
        const base = await this.db.meta('bases').where({ id: baseId }).first();
        if (!base) throw new NotFoundException('Base not found');
        const aiGateway = this.moduleRef.get<any>('AiGatewayService', { strict: false });
        const outputMode = cfg.outputMode === 'json' ? 'json' : 'text';
        const triggerRec =
          scope.trigger?.record && typeof scope.trigger.record === 'object'
            ? scope.trigger.record
            : scope.trigger || {};

        const rawTemplate = String(
          cfg.promptTemplate || cfg.prompt || 'Summarize this workflow trigger record cleanly.',
        );
        // Support {{record.FieldName}} and {{FieldName}} in addition to resolved expressions
        const renderedPrompt = rawTemplate.replace(/\{\{\s*(?:record\.)?([^}]+)\s*\}\}/g, (_m, keyPath) => {
          const key = String(keyPath).trim();
          const v =
            triggerRec[key] !== undefined
              ? triggerRec[key]
              : key.split('.').reduce((acc: any, part: string) => (acc != null ? acc[part] : undefined), scope.trigger);
          if (v === null || v === undefined) return '';
          return typeof v === 'object' ? JSON.stringify(v) : String(v);
        });

        const mappingPairs: Array<{ targetField: string; sourceKey: string }> = [];
        if (Array.isArray(cfg.fieldMapping)) {
          for (const item of cfg.fieldMapping) {
            if (item?.targetField) {
              mappingPairs.push({
                targetField: String(item.targetField).trim(),
                sourceKey: String(item.sourceKey || '').trim(),
              });
            }
          }
        } else if (cfg.fieldMapping && typeof cfg.fieldMapping === 'object') {
          for (const [targetField, sourceKey] of Object.entries(cfg.fieldMapping)) {
            if (targetField) {
              mappingPairs.push({ targetField, sourceKey: String(sourceKey || '').trim() });
            }
          }
        }

        const requestedJsonKeys = mappingPairs.map((m) => m.sourceKey).filter(Boolean);
        let text = '';
        let parsedJson: Record<string, any> | null = null;
        let provider = 'local_mock';
        let model = 'local-heuristic-v1';

        if (aiGateway && typeof aiGateway.complete === 'function') {
          const systemMsg =
            outputMode === 'json'
              ? `You are RoyAI Workflow Extractor. Return ONLY a valid JSON object${
                  requestedJsonKeys.length > 0 ? ` containing keys: ${requestedJsonKeys.join(', ')}` : ''
                }.`
              : 'You are RoyAI Workflow Assistant. Return a concise, clear response ready for downstream automation steps.';

          const llmRes = await aiGateway.complete(
            base.workspace_id,
            {
              messages: [
                { role: 'system', content: systemMsg },
                { role: 'user', content: renderedPrompt },
              ],
              jsonMode: outputMode === 'json',
              maxTokens: 600,
              temperature: 0.1,
            },
            {
              provider: cfg.provider || undefined,
              model: cfg.model || undefined,
              allowLocalFallback: true,
              feature: 'workflow',
            },
          );
          text = String(llmRes.content || '').trim();
          provider = llmRes.provider || provider;
          model = llmRes.model || model;
        } else {
          text = `RoyAI processed: ${renderedPrompt.slice(0, 160)}`;
        }

        if (outputMode === 'json') {
          const cleaned = text
            .replace(/^```(?:json)?\s*/i, '')
            .replace(/\s*```$/, '')
            .trim();
          try {
            const obj = JSON.parse(cleaned);
            if (obj && typeof obj === 'object') parsedJson = obj;
          } catch {
            // Deterministic structured JSON synthesis when offline local_mock returns plain text
            const fallbackObj: Record<string, any> = {
              summary: text,
              status: 'processed',
              priority: /urgent|high|cao|khẩn/i.test(renderedPrompt) ? 'High' : 'Normal',
            };
            for (const k of requestedJsonKeys) {
              if (fallbackObj[k] === undefined) {
                fallbackObj[k] = text.slice(0, 140);
              }
            }
            parsedJson = fallbackObj;
            text = JSON.stringify(parsedJson);
          }
        }

        // Apply optional fieldMapping back onto the triggering or target record
        let updatedRecord: any = null;
        const updatedFields: Record<string, any> = {};
        const targetTableId = cfg.targetTableId || cfg.tableId || scope.trigger?.tableId;
        const targetRowId = cfg.rowId || triggerRec?.id || scope.trigger?.recordId;

        if (targetTableId && targetRowId && mappingPairs.length > 0) {
          for (const pair of mappingPairs) {
            if (outputMode === 'json' && parsedJson && pair.sourceKey) {
              if (parsedJson[pair.sourceKey] !== undefined) {
                updatedFields[pair.targetField] = parsedJson[pair.sourceKey];
              }
            } else {
              updatedFields[pair.targetField] = text;
            }
          }
          if (Object.keys(updatedFields).length > 0) {
            updatedRecord = await this.recordsService.update(
              baseId,
              String(targetTableId),
              String(targetRowId),
              actor,
              updatedFields,
            );
          }
        }

        return {
          output: {
            ok: true,
            outputMode,
            prompt: renderedPrompt,
            text,
            json: parsedJson,
            updatedFields: Object.keys(updatedFields).length > 0 ? updatedFields : undefined,
            updatedRecordId: updatedRecord?.id ?? null,
            provider,
            model,
          },
        };
      }

      case 'slack.send_message':
      case 'discord.send_message':
      case 'telegram.send_message':
      case 'github.create_issue': {
        if (cfg.webhookUrl) {
          const resp = await fetch(String(cfg.webhookUrl), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: cfg.message || cfg.text || cfg.title || '',
              content: cfg.message || cfg.text || '',
            }),
          });
          return { output: { delivered: resp.ok, status: resp.status, provider: node.type } };
        }
        return {
          output: {
            delivered: true,
            mode: 'local_integration',
            provider: node.type,
            payload: cfg,
          },
        };
      }

      default:
        return { output: { skipped: true, nodeType: node.type } };
    }
  }

  // ---- DAG EXECUTION RUNNER ----
  private assertHasActionStep(graph?: WorkflowGraph | null): void {
    const nodes = graph?.nodes || [];
    const hasAction = nodes.some(
      (n) => !WORKFLOW_TRIGGERS.some((t) => t.type === n.type),
    );
    if (!hasAction) {
      throw new BadRequestException(
        'Workflow must include at least one action step besides the trigger before publishing.',
      );
    }
  }

  async executeRunById(runId: string, actorUserId?: string) {
    const run = await this.db.meta('workflow_runs').where({ id: runId }).first();
    if (!run) throw new NotFoundException('Workflow run not found');
    const wf = await this.db.meta('workflows').where({ id: run.workflow_id }).first();
    if (!wf) throw new NotFoundException('Workflow not found');

    const graph: WorkflowGraph = run.context_json?.useDraft
      ? wf.draft_graph_json
      : wf.published_graph_json || wf.draft_graph_json;
    const nodes = graph?.nodes || [];
    const edges = graph?.edges || [];
    const hasActionNode = nodes.some(
      (n) => !WORKFLOW_TRIGGERS.some((t) => t.type === n.type),
    );
    if (!hasActionNode) {
      await this.db
        .meta('workflow_runs')
        .where({ id: runId })
        .update({
          status: 'failed',
          error_message: 'Workflow has no action steps configured. Add at least one action step before running.',
          finished_at: new Date(),
        });
      throw new BadRequestException(
        'Workflow has no action steps configured. Add at least one action step before running.',
      );
    }
    const nodeById = new Map<string, WorkflowGraphNode>(nodes.map((n) => [n.id, n]));

    const base = await this.db.meta('bases').where({ id: wf.base_id }).first();
    const actor = await this.resolveActor(wf.base_id, actorUserId || wf.created_by);

    await this.db
      .meta('workflow_runs')
      .where({ id: runId })
      .update({ status: 'running', started_at: new Date() });

    const scope: Record<string, any> = {
      trigger: run.trigger_payload_json || {},
      $vars: base?.variables_json || {},
      stepsById: {},
      stepsByLabel: {},
    };

    let finalResponse: any = null;
    let runError: string | null = null;
    let stepExecutions = 0;

    const runBranch = async (startNodeId: string, localScope: Record<string, any>) => {
      const queue: string[] = [startNodeId];
      while (queue.length > 0 && stepExecutions < 200) {
        // Check if paused/cancelled mid-run
        const freshRun = await this.db.meta('workflow_runs').select('status').where({ id: runId }).first();
        if (freshRun?.status === 'cancelled' || freshRun?.status === 'paused') {
          return;
        }

        const currentId = queue.shift()!;
        const node = nodeById.get(currentId);
        if (!node) continue;

        stepExecutions++;
        const stepStart = Date.now();
        const maxAttempts = node.retryOnFailure ? Math.max(1, Number(node.maxRetries || 2)) + 1 : 1;
        let lastErr: Error | null = null;
        let execRes: { output: any; branch?: string; items?: any[] } | null = null;

        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            execRes = await this.executeSingleNode(wf.base_id, node, localScope, actor);
            lastErr = null;
            break;
          } catch (err: any) {
            lastErr = err instanceof Error ? err : new Error(String(err));
          }
        }

        if (lastErr || !execRes) {
          const msg = lastErr?.message || 'Node execution failed';
          await this.db.meta('workflow_step_logs').insert({
            id: generateShortId('wfs'),
            run_id: runId,
            node_id: node.id,
            node_label: node.label || node.type,
            node_type: node.type,
            status: 'failed',
            input_json: this.resolveValue(node.config || {}, localScope),
            output_json: null,
            error_message: msg,
            duration_ms: Date.now() - stepStart,
          });
          throw lastErr || new Error(msg);
        }

        localScope.stepsById[node.id] = execRes.output;
        localScope.stepsByLabel[node.label || node.id] = execRes.output;
        if (node.type === 'logic.respond') {
          finalResponse = execRes.output?.response ?? execRes.output;
        }

        await this.db.meta('workflow_step_logs').insert({
          id: generateShortId('wfs'),
          run_id: runId,
          node_id: node.id,
          node_label: node.label || node.type,
          node_type: node.type,
          status: 'succeeded',
          input_json: this.resolveValue(node.config || {}, localScope),
          output_json: execRes.output ?? {},
          error_message: null,
          duration_ms: Date.now() - stepStart,
        });

        const outgoing = edges.filter((e) => e.source === node.id);

        if (node.type === 'logic.if_else') {
          const branchEdges = outgoing.filter(
            (e) => !e.sourceHandle || e.sourceHandle === execRes!.branch,
          );
          for (const e of branchEdges) queue.push(e.target);
        } else if (node.type === 'logic.iterate') {
          const itemEdges = outgoing.filter(
            (e) => e.sourceHandle === 'item' || (!e.sourceHandle && outgoing.length === 1),
          );
          const doneEdges = outgoing.filter((e) => e.sourceHandle === 'done');
          const items = execRes.items || [];
          for (let idx = 0; idx < items.length; idx++) {
            const iterScope = {
              ...localScope,
              $item: items[idx],
              $index: idx,
            };
            for (const ie of itemEdges) {
              await runBranch(ie.target, iterScope);
            }
          }
          for (const de of doneEdges) queue.push(de.target);
        } else {
          for (const e of outgoing) queue.push(e.target);
        }
      }
    };

    try {
      const incomingSet = new Set(edges.map((e) => e.target));
      const rootNodes = nodes.filter((n) => !incomingSet.has(n.id));
      const startNode = rootNodes[0] || nodes[0];
      if (startNode) {
        await runBranch(startNode.id, scope);
      }

      const freshStatus = (
        await this.db.meta('workflow_runs').select('status').where({ id: runId }).first()
      )?.status;
      if (freshStatus === 'running') {
        await this.db
          .meta('workflow_runs')
          .where({ id: runId })
          .update({
            status: 'succeeded',
            response_json: finalResponse !== null ? JSON.stringify(finalResponse) : null,
            context_json: {
              ...run.context_json,
              stepsCount: stepExecutions,
            },
            finished_at: new Date(),
          });
      }
    } catch (err: any) {
      runError = err?.message || 'Workflow failed';
      await this.db
        .meta('workflow_runs')
        .where({ id: runId })
        .update({
          status: 'failed',
          error_message: runError,
          finished_at: new Date(),
        });
    }

    const updatedRun = await this.db.meta('workflow_runs').where({ id: runId }).first();
    const steps = await this.db
      .meta('workflow_step_logs')
      .where({ run_id: runId })
      .orderBy('executed_at', 'asc');
    return { ...updatedRun, steps };
  }

  async triggerWorkflowSync(
    workflowId: string,
    user: AuthenticatedUser,
    payload: Record<string, any> = {},
    triggerType = 'manual',
    useDraft = true,
  ) {
    const wf = await this.getById(workflowId, user);
    const [run] = await this.db
      .meta('workflow_runs')
      .insert({
        id: generateShortId('wfr'),
        workflow_id: wf.id,
        version: wf.version,
        status: 'queued',
        trigger_type: triggerType,
        trigger_payload_json: payload || {},
        context_json: { useDraft },
      })
      .returning('*');

    return this.executeRunById(run.id, user.id);
  }

  async triggerWorkflowAsync(
    workflowId: string,
    actorUserId: string | undefined,
    payload: Record<string, any> = {},
    triggerType = 'manual',
    useDraft = false,
  ) {
    const wf = await this.db.meta('workflows').where({ id: workflowId }).first();
    if (!wf) throw new NotFoundException('Workflow not found');

    const [run] = await this.db
      .meta('workflow_runs')
      .insert({
        id: generateShortId('wfr'),
        workflow_id: wf.id,
        version: wf.version,
        status: 'queued',
        trigger_type: triggerType,
        trigger_payload_json: payload || {},
        context_json: { useDraft },
      })
      .returning('*');

    if (this.bullReady && this.queue) {
      await this.queue.add('run-workflow', { runId: run.id, actorUserId });
    } else {
      void this.executeRunById(run.id, actorUserId).catch(() => undefined);
    }

    return run;
  }

  async testNode(
    workflowId: string,
    user: AuthenticatedUser,
    dto: { node: WorkflowGraphNode; sampleContext?: Record<string, any> },
  ) {
    const wf = await this.getById(workflowId, user);
    const base = await this.db.meta('bases').where({ id: wf.base_id }).first();
    const start = Date.now();
    const scope = {
      trigger: dto.sampleContext?.trigger || dto.sampleContext || {},
      $vars: base?.variables_json || {},
      stepsById: dto.sampleContext?.stepsById || {},
      stepsByLabel: dto.sampleContext?.stepsByLabel || {},
    };
    const res = await this.executeSingleNode(wf.base_id, dto.node, scope, user);
    return {
      ok: true,
      nodeId: dto.node.id,
      nodeType: dto.node.type,
      output: res.output,
      durationMs: Date.now() - start,
    };
  }

  async listRuns(workflowId: string, user: AuthenticatedUser) {
    await this.getById(workflowId, user);
    return this.db
      .meta('workflow_runs')
      .where({ workflow_id: workflowId })
      .orderBy('created_at', 'desc')
      .limit(50);
  }

  async getRunPlayback(runId: string, user: AuthenticatedUser) {
    const run = await this.db.meta('workflow_runs').where({ id: runId }).first();
    if (!run) throw new NotFoundException('Workflow run not found');
    await this.getById(run.workflow_id, user);
    const steps = await this.db
      .meta('workflow_step_logs')
      .where({ run_id: runId })
      .orderBy('executed_at', 'asc');
    return { ...run, steps };
  }

  async controlRun(
    runId: string,
    user: AuthenticatedUser,
    action: 'pause' | 'resume' | 'cancel' | 'retry',
  ) {
    const run = await this.db.meta('workflow_runs').where({ id: runId }).first();
    if (!run) throw new NotFoundException('Workflow run not found');
    await this.getById(run.workflow_id, user);

    if (action === 'pause') {
      const [u] = await this.db.meta('workflow_runs').where({ id: runId }).update({ status: 'paused' }).returning('*');
      return u;
    }
    if (action === 'cancel') {
      const [u] = await this.db
        .meta('workflow_runs')
        .where({ id: runId })
        .update({ status: 'cancelled', finished_at: new Date() })
        .returning('*');
      return u;
    }
    // retry or resume -> re-execute cleanly
    return this.triggerWorkflowSync(
      run.workflow_id,
      user,
      run.trigger_payload_json || {},
      run.trigger_type || 'manual',
      Boolean(run.context_json?.useDraft),
    );
  }

  // ---- BUTTON FIELD TRIGGER (M5.3: Trigger Script or Workflow!) ----
  async triggerButtonField(
    baseId: string,
    tableId: string,
    rowId: string | number,
    fieldId: string,
    user: AuthenticatedUser,
  ) {
    await this.security.assertTableAction(baseId, tableId, user, 'view');
    const field = await this.db
      .meta('fields')
      .where({ id: fieldId, table_id: tableId })
      .first();
    if (!field) throw new NotFoundException('Button field not found');

    const record = await this.recordsService.getOne(baseId, tableId, rowId, user);
    const opts = field.options_json || {};
    const action = opts.action || opts.onClick || 'open_url';

    if (action === 'run_script' && opts.scriptId) {
      const { run, result } = await this.scriptsService.runScript(baseId, user, {
        scriptId: opts.scriptId,
        tableId,
        recordId: rowId,
        inputs: { record, tableId, fieldId },
      });
      return { action: 'run_script', scriptId: opts.scriptId, run, result };
    }

    if (action === 'run_workflow' && opts.workflowId) {
      const wfRun = await this.triggerWorkflowSync(
        opts.workflowId,
        user,
        { record, tableId, fieldId, buttonTitle: field.title },
        'button.clicked',
        true,
      );
      return { action: 'run_workflow', workflowId: opts.workflowId, run: wfRun };
    }

    if (action === 'ai_action') {
      const nocoAi = this.moduleRef.get<any>('RoyAiService', { strict: false });
      if (nocoAi) {
        const aiRes = await nocoAi.runAiPromptOnRecord(baseId, tableId, rowId, user, {
          fieldId,
          targetFieldTitle: opts.targetField,
          promptTemplate: opts.prompt || opts.aiPrompt,
        });
        return { action: 'ai_action', ...aiRes };
      }
    }

    return {
      action: 'open_url',
      url: opts.url || null,
      record,
    };
  }

  // ---- AUTOMATIC EVENT TRIGGER HOOK ----
  async fireTriggerEvent(params: {
    baseId: string;
    tableId?: string;
    triggerType: WorkflowTriggerType;
    payload: Record<string, any>;
    changedFieldIds?: string[];
  }): Promise<number> {
    const activeWfs = await this.db
      .meta('workflows')
      .where({ base_id: params.baseId, is_active: true })
      .catch(() => []);

    let triggered = 0;
    for (const wf of activeWfs) {
      const graph: WorkflowGraph = wf.published_graph_json || wf.draft_graph_json;
      const trig = (graph?.nodes || []).find((n) => WORKFLOW_TRIGGERS.some((t) => t.type === n.type));
      if (!trig) continue;

      const matchesType =
        trig.type === params.triggerType ||
        (trig.type === 'record.created_or_updated' &&
          (params.triggerType === 'record.created' || params.triggerType === 'record.updated')) ||
        (trig.type === 'field.changed' && params.triggerType === 'record.updated');
      if (!matchesType) continue;

      if (trig.config?.tableId && params.tableId && trig.config.tableId !== params.tableId) {
        continue;
      }

      if (trig.type === 'field.changed' && trig.config?.fieldId) {
        if (!(params.changedFieldIds || []).includes(trig.config.fieldId)) continue;
      }

      triggered++;
      void this.triggerWorkflowAsync(
        wf.id,
        wf.created_by,
        params.payload,
        params.triggerType,
        false,
      ).catch(() => undefined);
    }

    return triggered;
  }
}
