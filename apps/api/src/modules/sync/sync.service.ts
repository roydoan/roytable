import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import {
  generateShortId,
  type SyncConfigDto,
  type SyncRunLogDto,
  type SyncType,
} from '@nc/shared';
import { decryptSecret, encryptSecret } from '../../common/crypto.util';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { resolveOptionalRedis } from '../../common/redis-probe.util';
import { DatabaseService } from '../../database/database.service';
import { RecordsService } from '../records/records.service';
import { SecurityService } from '../security/security.service';

@Injectable()
export class SyncService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SyncService.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private bullReady = false;

  constructor(
    private readonly db: DatabaseService,
    private readonly security: SecurityService,
    private readonly recordsService: RecordsService,
  ) {}

  async onModuleInit() {
    try {
      const redisConn = await resolveOptionalRedis();
      if (!redisConn) {
        this.bullReady = false;
        this.logger.log('Redis not running/configured — Sync engine using direct runner (Zero-Docker mode)');
        return;
      }
      const connection = {
        ...redisConn,
        maxRetriesPerRequest: null as null,
      };
      this.queue = new Queue('nc-sync-engine', { connection });
      this.worker = new Worker(
        'nc-sync-engine',
        async (job) => {
          const { syncId, actorUserId, triggerMode } = job.data as {
            syncId: string;
            actorUserId?: string;
            triggerMode?: 'manual' | 'scheduled';
          };
          await this.executeSyncInternal(syncId, actorUserId, triggerMode || 'scheduled');
        },
        { connection, concurrency: 2 },
      );
      this.worker.on('error', (err) => this.logger.warn(`Sync BullMQ worker warning: ${err.message}`));
      this.bullReady = true;
    } catch (err: any) {
      this.logger.warn(`Sync BullMQ init degraded (direct mode active): ${err?.message}`);
      this.bullReady = false;
    }
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
  }

  private toDto(row: any): SyncConfigDto {
    return {
      id: row.id,
      base_id: row.base_id,
      target_table_id: row.target_table_id,
      title: row.title,
      sync_type: row.sync_type,
      source_meta_json: row.source_meta_json || {},
      schedule_cron: row.schedule_cron || null,
      is_active: Boolean(row.is_active),
      last_run_at: row.last_run_at || null,
      last_status: row.last_status || null,
      last_summary_json: row.last_summary_json || null,
      created_by: row.created_by || null,
      created_at: row.created_at,
      updated_at: row.updated_at,
    };
  }

  async listByBase(baseId: string, user: AuthenticatedUser): Promise<SyncConfigDto[]> {
    await this.security.resolveBaseAccess(baseId, user);
    const rows = await this.db
      .meta('sync_configs')
      .where({ base_id: baseId })
      .orderBy('created_at', 'desc');
    return rows.map((r: any) => this.toDto(r));
  }

  async getById(syncId: string, user: AuthenticatedUser): Promise<SyncConfigDto> {
    const row = await this.db.meta('sync_configs').where({ id: syncId }).first();
    if (!row) throw new NotFoundException('Sync config not found');
    await this.security.resolveBaseAccess(row.base_id, user);
    return this.toDto(row);
  }

  async create(
    baseId: string,
    user: AuthenticatedUser,
    dto: {
      target_table_id: string;
      title: string;
      sync_type: SyncType;
      source_config?: Record<string, any>;
      source_meta_json?: Record<string, any>;
      schedule_cron?: string | null;
      is_active?: boolean;
      createSidebarSection?: boolean;
    },
  ): Promise<SyncConfigDto> {
    await this.security.resolveBaseAccess(baseId, user);
    if (!dto.target_table_id) throw new BadRequestException('target_table_id is required');

    const id = generateShortId('snc');
    const srcCfg = dto.source_config || dto.source_meta_json || {};
    const safeMeta: Record<string, any> = { ...(dto.source_meta_json || srcCfg) };
    // Strip secrets from non-encrypted meta display column
    delete safeMeta.token;
    delete safeMeta.apiKey;
    delete safeMeta.password;
    delete safeMeta.headers;

    const [created] = await this.db
      .meta('sync_configs')
      .insert({
        id,
        base_id: baseId,
        target_table_id: dto.target_table_id,
        title: dto.title?.trim() || `${dto.sync_type.toUpperCase()} Sync`,
        sync_type: dto.sync_type,
        source_config_enc: encryptSecret(JSON.stringify(srcCfg)),
        source_meta_json: JSON.stringify(safeMeta),
        schedule_cron: dto.schedule_cron?.trim() || null,
        is_active: dto.is_active !== false,
        created_by: user.id,
      })
      .returning('*');

    if (dto.createSidebarSection) {
      await this.db
        .meta('sidebar_sections')
        .insert({
          id: generateShortId('sec'),
          base_id: baseId,
          entity_type: 'sync',
          entity_id: created.id,
          title: created.title,
          order_index: 520,
        })
        .catch(() => undefined);
    }

    await this.syncBullSchedule(created);
    return this.toDto(created);
  }

  async update(
    syncId: string,
    user: AuthenticatedUser,
    dto: {
      title?: string;
      source_config?: Record<string, any>;
      source_meta_json?: Record<string, any>;
      schedule_cron?: string | null;
      is_active?: boolean;
    },
  ): Promise<SyncConfigDto> {
    const existing = await this.db.meta('sync_configs').where({ id: syncId }).first();
    if (!existing) throw new NotFoundException('Sync config not found');
    await this.security.resolveBaseAccess(existing.base_id, user);

    let nextEnc = existing.source_config_enc;
    let nextMeta = existing.source_meta_json;
    if (dto.source_config) {
      nextEnc = encryptSecret(JSON.stringify(dto.source_config));
      const safeMeta = { ...dto.source_config };
      delete safeMeta.token;
      delete safeMeta.apiKey;
      delete safeMeta.password;
      delete safeMeta.headers;
      nextMeta = safeMeta;
    } else if (dto.source_meta_json) {
      nextMeta = dto.source_meta_json;
    }

    const [updated] = await this.db
      .meta('sync_configs')
      .where({ id: syncId })
      .update({
        title: dto.title?.trim() || existing.title,
        source_config_enc: nextEnc,
        source_meta_json: JSON.stringify(nextMeta),
        schedule_cron: dto.schedule_cron !== undefined ? dto.schedule_cron?.trim() || null : existing.schedule_cron,
        is_active: dto.is_active !== undefined ? Boolean(dto.is_active) : existing.is_active,
        updated_at: new Date(),
      })
      .returning('*');

    await this.syncBullSchedule(updated);
    return this.toDto(updated);
  }

  async remove(syncId: string, user: AuthenticatedUser) {
    const existing = await this.db.meta('sync_configs').where({ id: syncId }).first();
    if (!existing) throw new NotFoundException('Sync config not found');
    await this.security.resolveBaseAccess(existing.base_id, user);
    await this.db.meta('sync_configs').where({ id: syncId }).delete();
    await this.db
      .meta('sidebar_sections')
      .where({ entity_type: 'sync', entity_id: syncId })
      .delete()
      .catch(() => undefined);
    if (this.bullReady && this.queue) {
      await this.queue.removeJobScheduler(`sync:${syncId}`).catch(() => undefined);
    }
    return { deleted: true, id: syncId };
  }

  async listRuns(syncId: string, user: AuthenticatedUser): Promise<SyncRunLogDto[]> {
    await this.getById(syncId, user);
    return this.db
      .meta('sync_runs')
      .where({ sync_config_id: syncId })
      .orderBy('started_at', 'desc')
      .limit(30);
  }

  async triggerNow(syncId: string, user: AuthenticatedUser): Promise<SyncRunLogDto> {
    await this.getById(syncId, user);
    return this.executeSyncInternal(syncId, user.id, 'manual');
  }

  private async syncBullSchedule(cfg: any) {
    if (!this.bullReady || !this.queue) return;
    const schedulerId = `sync:${cfg.id}`;
    if (cfg.is_active && cfg.schedule_cron) {
      await this.queue
        .upsertJobScheduler(
          schedulerId,
          { pattern: cfg.schedule_cron },
          {
            name: 'run-sync',
            data: { syncId: cfg.id, actorUserId: cfg.created_by, triggerMode: 'scheduled' },
          },
        )
        .catch((err) => this.logger.warn(`Failed to schedule sync ${cfg.id}: ${err.message}`));
    } else {
      await this.queue.removeJobScheduler(schedulerId).catch(() => undefined);
    }
  }

  private async executeSyncInternal(
    syncId: string,
    actorUserId: string | undefined,
    triggerMode: 'manual' | 'scheduled',
  ): Promise<SyncRunLogDto> {
    const cfg = await this.db.meta('sync_configs').where({ id: syncId }).first();
    if (!cfg) throw new NotFoundException('Sync config not found');

    const start = Date.now();
    const [runRow] = await this.db
      .meta('sync_runs')
      .insert({
        id: generateShortId('srun'),
        sync_config_id: syncId,
        status: 'running',
        trigger_mode: triggerMode,
      })
      .returning('*');

    const actorUser = await this.resolveActor(actorUserId || cfg.created_by);

    try {
      const decrypted: Record<string, any> = cfg.source_config_enc
        ? JSON.parse(decryptSecret(cfg.source_config_enc))
        : cfg.source_meta_json || {};

      let incomingRows: Array<Record<string, any>> = [];
      let defaultKeyField = decrypted.keyField || 'Title';

      switch (cfg.sync_type as SyncType) {
        case 'nocodb':
          incomingRows = await this.fetchNocoDbSyncRows(decrypted, actorUser);
          break;
        case 'calendar':
          incomingRows = await this.fetchCalendarIcsRows(decrypted);
          defaultKeyField = decrypted.keyField || 'Title';
          break;
        case 'app':
          incomingRows = await this.fetchAppSyncRows(decrypted);
          defaultKeyField = decrypted.keyField || 'Title';
          break;
        case 'custom':
          incomingRows = await this.fetchCustomHttpJsonRows(decrypted);
          break;
        default:
          throw new BadRequestException(`Unsupported sync_type: ${cfg.sync_type}`);
      }

      const mappedRows = this.applyFieldMapping(incomingRows, decrypted.fieldMapping);
      const stats = await this.upsertIntoTargetTable(
        cfg.base_id,
        cfg.target_table_id,
        defaultKeyField,
        mappedRows,
        actorUser,
      );

      const durationMs = Date.now() - start;
      const [finished] = await this.db
        .meta('sync_runs')
        .where({ id: runRow.id })
        .update({
          status: 'succeeded',
          inserted_count: stats.inserted,
          updated_count: stats.updated,
          skipped_count: stats.skipped,
          details_json: JSON.stringify({ fetched: incomingRows.length, keyField: defaultKeyField }),
          duration_ms: durationMs,
          finished_at: new Date(),
        })
        .returning('*');

      await this.db
        .meta('sync_configs')
        .where({ id: syncId })
        .update({
          last_run_at: new Date(),
          last_status: 'succeeded',
          last_summary_json: JSON.stringify(stats),
          updated_at: new Date(),
        });

      return finished;
    } catch (err: any) {
      const durationMs = Date.now() - start;
      const msg = err?.message || 'Sync run failed';
      const [failed] = await this.db
        .meta('sync_runs')
        .where({ id: runRow.id })
        .update({
          status: 'failed',
          error_message: msg,
          duration_ms: durationMs,
          finished_at: new Date(),
        })
        .returning('*');

      await this.db
        .meta('sync_configs')
        .where({ id: syncId })
        .update({
          last_run_at: new Date(),
          last_status: 'failed',
          last_summary_json: JSON.stringify({ error: msg }),
          updated_at: new Date(),
        });

      return failed;
    }
  }

  private async resolveActor(userId?: string): Promise<AuthenticatedUser> {
    const u = userId ? await this.db.meta('users').where({ id: userId }).first() : null;
    return {
      id: u?.id || userId || 'system',
      email: u?.email || 'sync@local.erp',
      display_name: u?.display_name || 'Sync Engine',
      is_super_admin: Boolean(u?.is_super_admin),
      authType: 'jwt',
    };
  }

  // ---- 1. RoyTable Sync (mirror a shared view or local table across bases!) ----
  private async fetchNocoDbSyncRows(
    cfg: Record<string, any>,
    actor: AuthenticatedUser,
  ): Promise<Array<Record<string, any>>> {
    let sourceBaseId = cfg.sourceBaseId;
    let sourceTableId = cfg.sourceTableId;

    if (cfg.shareSlug) {
      const sv = await this.db
        .meta('shared_views')
        .where({ custom_slug: cfg.shareSlug, is_active: true })
        .orWhere({ uuid: cfg.shareSlug, is_active: true })
        .first();
      if (!sv) throw new NotFoundException(`Shared view "${cfg.shareSlug}" not found`);
      const vw = await this.db.meta('views').where({ id: sv.view_id }).first();
      if (!vw) throw new NotFoundException('Source view not found');
      const tbl = await this.db.meta('tables').where({ id: vw.table_id }).first();
      if (!tbl) throw new NotFoundException('Source table not found');
      sourceBaseId = tbl.base_id;
      sourceTableId = tbl.id;
    } else if (cfg.sourceViewId && !sourceTableId) {
      const vw = await this.db.meta('views').where({ id: cfg.sourceViewId }).first();
      if (!vw) throw new NotFoundException('Source view not found');
      const tbl = await this.db.meta('tables').where({ id: vw.table_id }).first();
      sourceBaseId = tbl.base_id;
      sourceTableId = tbl.id;
    }

    if (!sourceBaseId || !sourceTableId) {
      throw new BadRequestException('RoyTable Sync requires shareSlug or sourceBaseId + sourceTableId');
    }

    const res = await this.recordsService.list(sourceBaseId, sourceTableId, actor, {
      offset: 0,
      limit: 2000,
    });
    return (res.records || []).map((r) => {
      const copy: Record<string, any> = { ...r };
      delete copy.id;
      delete copy.nc_order;
      delete copy.created_at;
      delete copy.updated_at;
      return copy;
    });
  }

  // ---- 2. Calendar Sync (RFC 5545 ICS / CalDAV parser) ----
  private async fetchCalendarIcsRows(cfg: Record<string, any>): Promise<Array<Record<string, any>>> {
    let icsText = String(cfg.icsText || '');
    if (!icsText && cfg.url) {
      const headers: Record<string, string> = { ...(cfg.headers || {}) };
      if (cfg.username && cfg.password) {
        headers.Authorization = `Basic ${Buffer.from(`${cfg.username}:${cfg.password}`).toString('base64')}`;
      }
      const resp = await fetch(String(cfg.url), { headers });
      if (!resp.ok) throw new Error(`Calendar feed returned HTTP ${resp.status}`);
      icsText = await resp.text();
    }
    if (!icsText.trim()) throw new BadRequestException('Calendar Sync requires url or icsText');

    // Unfold RFC 5545 folded lines
    const unfolded = icsText.replace(/\r?\n[ \t]/g, '');
    const events: Array<Record<string, any>> = [];
    const blocks = unfolded.split(/BEGIN:VEVENT/i).slice(1);

    const parseIcsDate = (raw?: string): string | null => {
      if (!raw) return null;
      const m = raw.match(/(\d{4})(\d{2})(\d{2})/);
      return m ? `${m[1]}-${m[2]}-${m[3]}` : raw;
    };

    for (const blk of blocks) {
      const body = blk.split(/END:VEVENT/i)[0] || '';
      const getProp = (name: string) => {
        const m = body.match(new RegExp(`^${name}(?:;[^:]*)?:(.*)$`, 'mi'));
        return m ? m[1].trim() : '';
      };
      const summary = getProp('SUMMARY');
      const uid = getProp('UID') || summary;
      if (!uid && !summary) continue;
      events.push({
        ExternalId: uid,
        Title: summary || uid,
        StartDate: parseIcsDate(getProp('DTSTART')),
        EndDate: parseIcsDate(getProp('DTEND')),
        Location: getProp('LOCATION'),
        Description: getProp('DESCRIPTION'),
      });
    }
    return events;
  }

  // ---- 3. App Sync (GitHub / Linear / Jira) ----
  private async fetchAppSyncRows(cfg: Record<string, any>): Promise<Array<Record<string, any>>> {
    const provider = String(cfg.provider || 'github').toLowerCase();
    const headers: Record<string, string> = {
      Accept: 'application/json',
      'User-Agent': 'RoyTable-Sync',
      ...(cfg.headers || {}),
    };

    if (provider === 'github') {
      if (cfg.token) headers.Authorization = `Bearer ${cfg.token}`;
      const url =
        cfg.apiUrl ||
        `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/issues?state=all&per_page=50`;
      const resp = await fetch(url, { headers });
      if (!resp.ok) throw new Error(`GitHub Sync returned HTTP ${resp.status}`);
      const items: any = await resp.json();
      const arr = Array.isArray(items) ? items : [];
      return arr.map((it: any) => ({
        ExternalId: String(it.id ?? it.number ?? ''),
        Title: String(it.title ?? ''),
        Status: String(it.state ?? 'open'),
        Url: String(it.html_url ?? ''),
        Notes: String(it.body ?? '').slice(0, 1000),
      }));
    }

    if (provider === 'linear') {
      if (cfg.token) headers.Authorization = cfg.token;
      headers['Content-Type'] = 'application/json';
      const url = cfg.apiUrl || 'https://api.linear.app/graphql';
      const resp = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          query: '{ issues(first: 50) { nodes { id identifier title url state { name } } } }',
        }),
      });
      if (!resp.ok) throw new Error(`Linear Sync returned HTTP ${resp.status}`);
      const json: any = await resp.json();
      const nodes: any[] = json?.data?.issues?.nodes || [];
      return nodes.map((n: any) => ({
        ExternalId: String(n.identifier || n.id),
        Title: String(n.title || ''),
        Status: String(n.state?.name || 'Todo'),
        Url: String(n.url || ''),
      }));
    }

    if (provider === 'jira') {
      if (cfg.email && cfg.token) {
        headers.Authorization = `Basic ${Buffer.from(`${cfg.email}:${cfg.token}`).toString('base64')}`;
      } else if (cfg.token) {
        headers.Authorization = `Bearer ${cfg.token}`;
      }
      const url =
        cfg.apiUrl || `${String(cfg.baseUrl || '').replace(/\/+$/, '')}/rest/api/3/search?maxResults=50`;
      const resp = await fetch(url, { headers });
      if (!resp.ok) throw new Error(`Jira Sync returned HTTP ${resp.status}`);
      const json: any = await resp.json();
      const issues: any[] = json?.issues || [];
      return issues.map((iss: any) => ({
        ExternalId: String(iss.key || iss.id),
        Title: String(iss.fields?.summary || iss.key || ''),
        Status: String(iss.fields?.status?.name || 'Open'),
        Url: String(iss.self || ''),
      }));
    }

    throw new BadRequestException(`Unsupported app sync provider: ${provider}`);
  }

  // ---- 4. Custom Sync (Scheduled HTTP JSON Upsert) ----
  private async fetchCustomHttpJsonRows(cfg: Record<string, any>): Promise<Array<Record<string, any>>> {
    if (!cfg.url) throw new BadRequestException('Custom Sync requires url');
    const resp = await fetch(String(cfg.url), {
      method: String(cfg.method || 'GET').toUpperCase(),
      headers: { Accept: 'application/json', ...(cfg.headers || {}) },
    });
    if (!resp.ok) throw new Error(`Custom HTTP Sync returned HTTP ${resp.status}`);
    let data: any = await resp.json();
    if (cfg.dataPath) {
      for (const seg of String(cfg.dataPath).split('.')) {
        data = data?.[seg];
      }
    }
    return Array.isArray(data) ? data : data ? [data] : [];
  }

  private applyFieldMapping(
    rows: Array<Record<string, any>>,
    mapping?: Record<string, string>,
  ): Array<Record<string, any>> {
    if (!mapping || Object.keys(mapping).length === 0) return rows;
    const readPath = (obj: any, path: string) =>
      path.split('.').reduce((acc, seg) => (acc ? acc[seg] : undefined), obj);
    return rows.map((r) => {
      const out: Record<string, any> = {};
      for (const [targetField, sourcePath] of Object.entries(mapping)) {
        out[targetField] = readPath(r, sourcePath);
      }
      return out;
    });
  }

  private async upsertIntoTargetTable(
    baseId: string,
    targetTableId: string,
    keyField: string,
    rows: Array<Record<string, any>>,
    actor: AuthenticatedUser,
  ) {
    const targetFields = await this.db
      .meta('fields')
      .where({ table_id: targetTableId });
    const validFieldTitles = new Set(targetFields.map((f: any) => f.title));

    const existingList = await this.recordsService.list(baseId, targetTableId, actor, {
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

    for (const rawRow of rows) {
      const payload: Record<string, any> = {};
      for (const [k, v] of Object.entries(rawRow)) {
        if (validFieldTitles.has(k) && v !== undefined) payload[k] = v;
      }

      const keyVal = payload[keyField] ?? rawRow[keyField];
      if (keyVal === undefined || keyVal === null || String(keyVal).trim() === '') {
        if (Object.keys(payload).length === 0) {
          skipped++;
          continue;
        }
        await this.recordsService.create(baseId, targetTableId, actor, payload);
        inserted++;
        continue;
      }

      const match = byKey.get(String(keyVal).toLowerCase());
      if (match) {
        await this.recordsService.update(baseId, targetTableId, match.id, actor, payload);
        updated++;
      } else {
        const created = await this.recordsService.create(baseId, targetTableId, actor, payload);
        byKey.set(String(keyVal).toLowerCase(), created);
        inserted++;
      }
    }

    return { inserted, updated, skipped, total: rows.length };
  }
}
