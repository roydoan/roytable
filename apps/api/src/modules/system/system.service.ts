import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { spawn } from 'node:child_process';
import { ForbiddenException, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import knex from 'knex';
import { Client as MinioClient } from 'minio';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { probeTcpPort } from '../../common/redis-probe.util';
import { DatabaseService } from '../../database/database.service';
import { AttachmentsService } from '../attachments/attachments.service';
import { AuthService } from '../auth/auth.service';

export interface SystemConfigUpdateDto {
  operatingMode?: 'local' | 'team';
  databaseUrl?: string;
  storageDriver?: 'local' | 's3';
  localStorageDir?: string;
  s3Endpoint?: string;
  s3Port?: number;
  s3UseSsl?: boolean;
  s3Bucket?: string;
  s3AccessKey?: string;
  s3SecretKey?: string;
  apiPort?: number;
  webPort?: number;
}

@Injectable()
export class SystemService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SystemService.name);
  private startupPurgeTimer: NodeJS.Timeout | null = null;
  private dailyPurgeInterval: NodeJS.Timeout | null = null;

  constructor(
    private readonly db: DatabaseService,
    private readonly authService: AuthService,
    private readonly attachments: AttachmentsService,
  ) {}

  onModuleInit(): void {
    this.startupPurgeTimer = setTimeout(() => {
      void this.runAutomatic30DayPurge();
    }, 15_000);
    this.startupPurgeTimer.unref();

    this.dailyPurgeInterval = setInterval(() => {
      void this.runAutomatic30DayPurge();
    }, 24 * 60 * 60 * 1000);
    this.dailyPurgeInterval.unref();
  }

  onModuleDestroy(): void {
    if (this.startupPurgeTimer) clearTimeout(this.startupPurgeTimer);
    if (this.dailyPurgeInterval) clearInterval(this.dailyPurgeInterval);
  }

  async runAutomatic30DayPurge(): Promise<void> {
    try {
      let purgedBases = 0;
      let purgedHistoryRows = 0;
      let purgedOrphans = 0;

      // 1. Permanently purge soft-deleted bases older than 30 days (including physical schemas)
      const oldBases = await this.db
        .meta('bases')
        .select('id')
        .whereNotNull('deleted_at')
        .whereRaw(`deleted_at < NOW() - INTERVAL '30 days'`);

      for (const b of oldBases) {
        const clean = String(b.id || '').toLowerCase().replace(/[^a-z0-9_]/g, '_');
        const schema = `proj_${clean}`.slice(0, 63);
        if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(schema)) {
          await this.db.knex.raw(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`).catch(() => undefined);
        }
        await this.db.meta('bases').where({ id: b.id }).del().catch(() => undefined);
        purgedBases += 1;
      }

      // 2. Purge >30-day history & trash rows
      const historyTables = await this.getExistingHistoryTables();
      for (const ht of historyTables) {
        try {
          const delCount = await this.db
            .meta(ht.table)
            .whereRaw(`"${ht.tsCol}" < NOW() - INTERVAL '30 days'`)
            .del();
          purgedHistoryRows += Number(delCount || 0);
        } catch {
          // ignore optional table errors
        }
      }

      // 3. Purge unreferenced orphan uploads older than 30 days (never touches data/backups/)
      const uploadsDir = this.attachments.getRuntimeInfo().localDir;
      const scan = await this.findOrphanUploadFiles(uploadsDir);
      const cutoff30d = Date.now() - 30 * 24 * 60 * 60 * 1000;
      for (const orphan of scan.orphans) {
        if (orphan.mtimeMs < cutoff30d) {
          await fs.unlink(orphan.fullPath).catch(() => undefined);
          purgedOrphans += 1;
        }
      }

      this.logger.log(
        `Auto 30-day purge completed: ${purgedBases} expired bases, ${purgedHistoryRows} history rows, ${purgedOrphans} >30d orphan uploads removed.`,
      );
    } catch (err: any) {
      this.logger.warn(`Auto 30-day purge skipped (${err?.message || 'error'})`);
    }
  }

  assertCanManageSystem(user: AuthenticatedUser) {
    const authMode = this.authService.getAuthMode();
    if (authMode.mode === 'local') return;
    if (user?.is_super_admin) return;
    throw new ForbiddenException('Only local owner or super-admin can manage system settings');
  }

  private resolveEnvPath(): string {
    // apps/api -> repo root .env
    const rootCandidate = path.resolve(process.cwd(), '../../.env');
    return rootCandidate;
  }

  private async readEnvMap(): Promise<{ envPath: string; map: Record<string, string>; raw: string }> {
    const envPath = this.resolveEnvPath();
    let raw = '';
    try {
      raw = await fs.readFile(envPath, 'utf8');
    } catch {
      raw = '';
    }
    const map: Record<string, string> = {};
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq === -1) continue;
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      map[k] = v;
    }
    return { envPath, map, raw };
  }

  private maskUrl(rawUrl: string): string {
    if (!rawUrl) return '';
    try {
      const u = new URL(rawUrl);
      const userPart = u.username ? `${u.username}:****@` : '';
      return `${u.protocol}//${userPart}${u.hostname}${u.port ? `:${u.port}` : ''}${u.pathname}`;
    } catch {
      return 'postgres://****';
    }
  }

  private maskSecret(val: string): string {
    if (!val) return '';
    if (val.length <= 4) return '****';
    return `${val.slice(0, 3)}****${val.slice(-2)}`;
  }

  async getConfig(user: AuthenticatedUser) {
    this.assertCanManageSystem(user);
    const { envPath, map } = await this.readEnvMap();
    const get = (k: string, fallback = '') => map[k] ?? process.env[k] ?? fallback;

    const authMode = this.authService.getAuthMode();
    const dbUrlRaw = get('DATABASE_URL', '');
    const dbHost = get('POSTGRES_HOST', 'localhost');
    const dbPort = Number(get('POSTGRES_PORT', '5432'));
    const dbName = get('POSTGRES_DB', 'roytable');
    const dbUser = get('POSTGRES_USER', 'roytable');

    const dbStart = Date.now();
    let dbConnected = false;
    let dbVersion = '';
    try {
      const res = await this.db.knex.raw('SELECT version() as version');
      dbConnected = true;
      dbVersion = String(res?.rows?.[0]?.version || 'PostgreSQL').split(',')[0];
    } catch {
      dbConnected = false;
    }
    const dbLatencyMs = Date.now() - dbStart;

    const storageRuntime = this.attachments.getRuntimeInfo();
    const storageDriver: 'local' | 's3' =
      (get('STORAGE_DRIVER', '').toLowerCase() === 's3' ||
        get('STORAGE_DRIVER', '').toLowerCase() === 'minio' ||
        (Boolean(get('S3_ENDPOINT', '')) && get('STORAGE_DRIVER', '').toLowerCase() !== 'local'))
        ? 's3'
        : 'local';

    const s3Endpoint = get('S3_ENDPOINT', '') || get('MINIO_ENDPOINT', 'localhost');
    const s3Port = Number(get('S3_PORT', '') || get('MINIO_PORT', '9000'));
    const s3UseSsl = (get('S3_USE_SSL', '') || get('MINIO_USE_SSL', 'false')) === 'true';
    const s3Bucket =
      get('S3_BUCKET', '') ||
      get('MINIO_BUCKET', '') ||
      'roytable-attachments';
    const s3AccessKey = get('S3_ACCESS_KEY', '') || get('MINIO_ROOT_USER', '');
    const s3SecretKey = get('S3_SECRET_KEY', '') || get('MINIO_ROOT_PASSWORD', '');

    const redisEnabled = get('REDIS_ENABLED', '').toLowerCase() !== 'false';
    const redisHost = get('REDIS_HOST', '');
    const redisPort = Number(get('REDIS_PORT', '6379'));
    const redisConnected = redisEnabled && redisHost ? await probeTcpPort(redisHost, redisPort, 200) : false;

    return {
      operatingMode: authMode.mode,
      database: {
        mode: dbUrlRaw ? 'url' : 'params',
        maskedUrl: dbUrlRaw ? this.maskUrl(dbUrlRaw) : `postgresql://${dbUser}:****@${dbHost}:${dbPort}/${dbName}`,
        hasCustomUrl: Boolean(dbUrlRaw),
        host: dbHost,
        port: dbPort,
        database: dbName,
        user: dbUser,
        connected: dbConnected,
        version: dbVersion,
        latencyMs: dbLatencyMs,
      },
      storage: {
        driver: storageDriver,
        activeRuntimeDriver: storageRuntime.driver,
        localDir: get('LOCAL_STORAGE_DIR', '') || storageRuntime.localDir,
        endpoint: s3Endpoint,
        port: s3Port,
        useSsl: s3UseSsl,
        bucket: s3Bucket,
        accessKeyMasked: this.maskSecret(s3AccessKey),
        hasSecretKey: Boolean(s3SecretKey),
      },
      redis: {
        enabled: redisEnabled,
        connected: redisConnected,
        mode: redisConnected ? 'redis' : 'in-memory',
      },
      ports: {
        apiPort: Number(get('API_PORT', '8080')),
        webPort: Number(get('WEB_PORT', '3000')),
      },
      dockerFreeReady: true,
      dataDir: path.resolve(process.cwd(), '../../data'),
      envPath,
    };
  }

  async openDataFolder(user: AuthenticatedUser, remoteAddress?: string) {
    this.assertCanManageSystem(user);
    const dataDir = path.resolve(process.cwd(), '../../data');
    await fs.mkdir(dataDir, { recursive: true }).catch(() => undefined);

    const ip = String(remoteAddress || '').toLowerCase();
    const isLocalRequest =
      ip === '127.0.0.1' ||
      ip === '::1' ||
      ip === '::ffff:127.0.0.1' ||
      ip === 'localhost' ||
      ip === '';

    if (isLocalRequest && process.platform === 'win32') {
      try {
        const child = spawn('explorer.exe', [dataDir], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        });
        child.unref();
        return { ok: true, opened: true, path: dataDir };
      } catch (err: any) {
        this.logger.warn(`Failed to open Explorer for ${dataDir}: ${err?.message}`);
        return { ok: true, opened: false, path: dataDir };
      }
    }

    return { ok: true, opened: false, path: dataDir };
  }

  async testDbConnection(
    user: AuthenticatedUser,
    dto: {
      databaseUrl?: string;
      host?: string;
      port?: number;
      database?: string;
      user?: string;
      password?: string;
      ssl?: boolean;
    },
  ) {
    this.assertCanManageSystem(user);
    const start = Date.now();

    // If no override provided, test current live database pool directly
    if (!dto?.databaseUrl?.trim() && !dto?.host?.trim()) {
      try {
        const res = await this.db.knex.raw('SELECT version() as version');
        const version = String(res?.rows?.[0]?.version || 'PostgreSQL').split(',')[0];
        return { ok: true, version, latencyMs: Date.now() - start, source: 'active' };
      } catch (err: any) {
        return { ok: false, error: err?.message || 'Database connection failed', latencyMs: Date.now() - start };
      }
    }

    const url = dto.databaseUrl?.trim();
    const client = knex({
      client: 'pg',
      connection: url
        ? {
            connectionString: url,
            ssl: url.includes('sslmode=require') || dto.ssl ? { rejectUnauthorized: false } : undefined,
          }
        : {
            host: dto.host || '127.0.0.1',
            port: Number(dto.port || 5432),
            database: dto.database || 'roytable',
            user: dto.user || 'postgres',
            password: dto.password || '',
            ssl: dto.ssl ? { rejectUnauthorized: false } : false,
          },
      pool: { min: 0, max: 1 },
      acquireConnectionTimeout: 5000,
    });

    try {
      const res = await client.raw('SELECT version() as version');
      const version = String(res?.rows?.[0]?.version || 'PostgreSQL').split(',')[0];
      return { ok: true, version, latencyMs: Date.now() - start, source: 'candidate' };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Database connection failed', latencyMs: Date.now() - start };
    } finally {
      await client.destroy().catch(() => undefined);
    }
  }

  async testStorageConnection(
    user: AuthenticatedUser,
    dto: {
      driver?: 'local' | 's3';
      localDir?: string;
      endpoint?: string;
      port?: number;
      useSsl?: boolean;
      bucket?: string;
      accessKey?: string;
      secretKey?: string;
    },
  ) {
    this.assertCanManageSystem(user);
    const driver = dto?.driver === 's3' ? 's3' : 'local';
    const start = Date.now();

    if (driver === 'local') {
      const targetDir = dto?.localDir?.trim()
        ? path.resolve(dto.localDir.trim())
        : this.attachments.getRuntimeInfo().localDir;
      try {
        await fs.mkdir(targetDir, { recursive: true });
        const probe = path.join(targetDir, `.roytable-probe-${Date.now()}`);
        await fs.writeFile(probe, 'ok', 'utf8');
        await fs.unlink(probe);
        return {
          ok: true,
          driver: 'local',
          path: targetDir,
          latencyMs: Date.now() - start,
        };
      } catch (err: any) {
        return {
          ok: false,
          driver: 'local',
          error: err?.message || 'Local storage directory is not writable',
          latencyMs: Date.now() - start,
        };
      }
    }

    const { map } = await this.readEnvMap();
    const get = (k: string, fallback = '') => map[k] ?? process.env[k] ?? fallback;
    const endPoint = dto?.endpoint?.trim() || get('S3_ENDPOINT', '') || get('MINIO_ENDPOINT', 'localhost');
    const port = Number(dto?.port || get('S3_PORT', '') || get('MINIO_PORT', '9000'));
    const useSSL = dto?.useSsl !== undefined ? Boolean(dto.useSsl) : (get('S3_USE_SSL', '') || get('MINIO_USE_SSL', 'false')) === 'true';
    const bucket = dto?.bucket?.trim() || get('S3_BUCKET', '') || 'roytable-attachments';
    const accessKey = dto?.accessKey?.trim() || get('S3_ACCESS_KEY', '') || get('MINIO_ROOT_USER', '');
    const secretKey = dto?.secretKey?.trim() || get('S3_SECRET_KEY', '') || get('MINIO_ROOT_PASSWORD', '');

    if (!endPoint || !accessKey || !secretKey) {
      return {
        ok: false,
        driver: 's3',
        error: 'Endpoint, Access Key, and Secret Key are required for S3 / R2 storage.',
        latencyMs: Date.now() - start,
      };
    }

    try {
      const client = new MinioClient({ endPoint, port, useSSL, accessKey, secretKey });
      const exists = await client.bucketExists(bucket);
      return {
        ok: true,
        driver: 's3',
        bucket,
        bucketExists: exists,
        latencyMs: Date.now() - start,
      };
    } catch (err: any) {
      return {
        ok: false,
        driver: 's3',
        error: err?.message || 'S3 / R2 connection failed',
        latencyMs: Date.now() - start,
      };
    }
  }

  async updateConfig(user: AuthenticatedUser, dto: SystemConfigUpdateDto) {
    this.assertCanManageSystem(user);
    const { envPath, raw } = await this.readEnvMap();
    const backupPath = `${envPath}.bak`;

    if (raw) {
      await fs.writeFile(backupPath, raw, 'utf8');
    }

    const updates: Record<string, string> = {};
    if (dto.operatingMode) {
      updates.AUTH_MODE = dto.operatingMode === 'team' ? 'team' : 'local';
    }
    if (dto.databaseUrl !== undefined) {
      updates.DATABASE_URL = dto.databaseUrl.trim();
    }
    if (dto.storageDriver) {
      updates.STORAGE_DRIVER = dto.storageDriver === 's3' ? 's3' : 'local';
    }
    if (dto.localStorageDir !== undefined && dto.localStorageDir.trim()) {
      updates.LOCAL_STORAGE_DIR = dto.localStorageDir.trim();
    }
    if (dto.storageDriver === 's3') {
      if (dto.s3Endpoint?.trim()) updates.S3_ENDPOINT = dto.s3Endpoint.trim();
      if (dto.s3Port) updates.S3_PORT = String(Number(dto.s3Port));
      if (dto.s3UseSsl !== undefined) updates.S3_USE_SSL = dto.s3UseSsl ? 'true' : 'false';
      updates.S3_BUCKET = dto.s3Bucket?.trim() || 'roytable-attachments';
      if (dto.s3AccessKey?.trim()) updates.S3_ACCESS_KEY = dto.s3AccessKey.trim();
      if (dto.s3SecretKey?.trim()) updates.S3_SECRET_KEY = dto.s3SecretKey.trim();
    }
    if (dto.apiPort && Number.isFinite(Number(dto.apiPort))) {
      updates.API_PORT = String(Number(dto.apiPort));
    }
    if (dto.webPort && Number.isFinite(Number(dto.webPort))) {
      updates.WEB_PORT = String(Number(dto.webPort));
    }

    const lines = raw ? raw.split(/\r?\n/) : [];
    const seen = new Set<string>();
    const nextLines = lines.map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) return line;
      const eq = trimmed.indexOf('=');
      if (eq === -1) return line;
      const key = trimmed.slice(0, eq).trim();
      if (key in updates) {
        seen.add(key);
        return `${key}=${updates[key]}`;
      }
      return line;
    });

    for (const [k, v] of Object.entries(updates)) {
      if (!seen.has(k)) {
        nextLines.push(`${k}=${v}`);
      }
    }

    await fs.writeFile(envPath, nextLines.join('\n') + '\n', 'utf8');
    this.logger.log(`Updated .env (${Object.keys(updates).join(', ')}); backup saved at ${backupPath}`);

    return {
      saved: true,
      restartRequired: true,
      updatedKeys: Object.keys(updates),
      backupPath,
    };
  }

  private async walkDirectory(
    dirPath: string,
  ): Promise<Array<{ fullPath: string; relPath: string; size: number; mtimeMs: number }>> {
    const out: Array<{ fullPath: string; relPath: string; size: number; mtimeMs: number }> = [];
    const visit = async (currentDir: string) => {
      let entries: any[];
      try {
        entries = await fs.readdir(currentDir, { withFileTypes: true });
      } catch {
        return;
      }
      for (const entry of entries) {
        const full = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          await visit(full);
        } else if (entry.isFile()) {
          try {
            const st = await fs.stat(full);
            out.push({
              fullPath: full,
              relPath: path.relative(dirPath, full).replace(/\\/g, '/'),
              size: st.size,
              mtimeMs: st.mtimeMs,
            });
          } catch {
            // ignore vanishing files
          }
        }
      }
    };
    await visit(dirPath);
    return out;
  }

  private async collectReferencedAttachmentTokens(): Promise<Set<string>> {
    const tokens = new Set<string>();
    const addToken = (raw: any) => {
      if (!raw || typeof raw !== 'string') return;
      const trimmed = raw.trim();
      if (!trimmed) return;
      tokens.add(trimmed);
      const cleanSlash = trimmed.replace(/^\/+/, '');
      tokens.add(cleanSlash);
      const base = path.posix.basename(cleanSlash.split('?')[0]);
      if (base) tokens.add(base);
    };

    try {
      const attFields = await this.db
        .meta('fields as f')
        .join('tables as t', 't.id', 'f.table_id')
        .select('t.base_id', 't.table_name', 'f.column_name')
        .where('f.uidt', 'Attachment');

      for (const af of attFields) {
        const cleanBase = String(af.base_id || '')
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '_');
        const schema = `proj_${cleanBase}`.slice(0, 63);
        const tableName = String(af.table_name || '');
        const colName = String(af.column_name || '');
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(schema)) continue;
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(tableName)) continue;
        if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(colName)) continue;

        const exists = await this.db
          .knex('information_schema.columns')
          .where({ table_schema: schema, table_name: tableName, column_name: colName })
          .first();
        if (!exists) continue;

        const rows = await this.db.knex
          .withSchema(schema)
          .table(tableName)
          .select(colName)
          .whereNotNull(colName);

        for (const r of rows) {
          let val = r[colName];
          if (typeof val === 'string' && val.trim().startsWith('[')) {
            try {
              val = JSON.parse(val);
            } catch {
              val = [];
            }
          }
          const items = Array.isArray(val) ? val : val && typeof val === 'object' ? [val] : [];
          for (const item of items) {
            if (!item || typeof item !== 'object') continue;
            addToken(item.id);
            addToken(item.path);
            addToken(item.url);
            addToken(item.thumbnailUrl);
            addToken(item.title);
            addToken(item.filename);
          }
        }
      }
    } catch (err: any) {
      this.logger.warn(`Attachment reference scan warning: ${err?.message}`);
    }

    return tokens;
  }

  private async findOrphanUploadFiles(uploadsDir: string) {
    const allFiles = await this.walkDirectory(uploadsDir);
    const totalBytes = allFiles.reduce((sum, f) => sum + f.size, 0);
    const referenced = await this.collectReferencedAttachmentTokens();
    const minAgeCutoff = Date.now() - 10 * 60 * 1000; // NEVER touch files modified within last 10 minutes

    const orphans = allFiles.filter((file) => {
      if (file.mtimeMs >= minAgeCutoff) return false;
      const baseName = path.posix.basename(file.relPath);
      if (referenced.has(file.relPath) || referenced.has(baseName)) return false;
      const attIdMatch = baseName.match(/^(att_[a-zA-Z0-9]+)_/);
      if (attIdMatch && referenced.has(attIdMatch[1])) return false;
      for (const tok of referenced) {
        if (tok.endsWith(`/${file.relPath}`) || tok.endsWith(`/${baseName}`)) {
          return false;
        }
      }
      return true;
    });

    return {
      allFiles,
      totalBytes,
      orphans,
      orphanBytes: orphans.reduce((sum, f) => sum + f.size, 0),
    };
  }

  private async getExistingHistoryTables(): Promise<Array<{ table: string; tsCol: string }>> {
    const candidates: Array<{ table: string; tsCol: string }> = [
      { table: 'audit_logs', tsCol: 'created_at' },
      { table: 'workflow_runs', tsCol: 'created_at' },
      { table: 'workflow_step_logs', tsCol: 'executed_at' },
      { table: 'webhook_logs', tsCol: 'created_at' },
      { table: 'record_revisions', tsCol: 'created_at' },
      { table: 'script_runs', tsCol: 'created_at' },
      { table: 'sync_runs', tsCol: 'started_at' },
      { table: 'form_email_logs', tsCol: 'created_at' },
      { table: 'trash_items', tsCol: 'deleted_at' },
    ];
    const rows = await this.db
      .knex('information_schema.columns')
      .select('table_name', 'column_name')
      .where({ table_schema: '_nc_meta' })
      .whereIn(
        'table_name',
        candidates.map((c) => c.table),
      );

    const colSet = new Set(rows.map((r: any) => `${r.table_name}.${r.column_name}`));
    return candidates.filter((c) => colSet.has(`${c.table}.${c.tsCol}`));
  }

  async getStorageStats(user: AuthenticatedUser) {
    this.assertCanManageSystem(user);
    const dataDir = path.resolve(process.cwd(), '../../data');
    const pgDataNativeDir = path.join(dataDir, 'pgdata_native');
    const uploadsDir = this.attachments.getRuntimeInfo().localDir;
    const logsDir = path.join(dataDir, 'logs');
    const backupsDir = path.join(dataDir, 'backups');
    const snapshotsDir = path.join(dataDir, 'snapshots');

    let dbBytes = 0;
    try {
      const sz = await this.db.knex.raw('SELECT pg_database_size(current_database())::bigint AS bytes');
      dbBytes = Number(sz?.rows?.[0]?.bytes || 0);
    } catch {
      dbBytes = 0;
    }

    const [pgFiles, uploadScan, logFiles, backupFiles, snapshotFiles, historyTables] =
      await Promise.all([
        this.walkDirectory(pgDataNativeDir),
        this.findOrphanUploadFiles(uploadsDir),
        this.walkDirectory(logsDir),
        this.walkDirectory(backupsDir),
        this.walkDirectory(snapshotsDir),
        this.getExistingHistoryTables(),
      ]);

    const pgDataBytes = pgFiles.reduce((sum, f) => sum + f.size, 0);
    const logsBytes = logFiles.reduce((sum, f) => sum + f.size, 0);
    const allBackupFiles = [...backupFiles, ...snapshotFiles];
    const backupsBytes = allBackupFiles.reduce((sum, f) => sum + f.size, 0);

    let staleDbRows = 0;
    for (const ht of historyTables) {
      try {
        const res = await this.db
          .meta(ht.table)
          .whereRaw(`"${ht.tsCol}" < NOW() - INTERVAL '30 days'`)
          .count<{ count: string }>('* as count')
          .first();
        staleDbRows += Number(res?.count || 0);
      } catch {
        // ignore optional table errors
      }
    }

    try {
      const oldTrashBases = await this.db
        .meta('bases')
        .whereNotNull('deleted_at')
        .whereRaw(`deleted_at < NOW() - INTERVAL '30 days'`)
        .count<{ count: string }>('* as count')
        .first();
      staleDbRows += Number(oldTrashBases?.count || 0);
    } catch {
      // ignore
    }

    const databaseBytes = Math.max(dbBytes, pgDataBytes);
    const totalBytes = databaseBytes + uploadScan.totalBytes + logsBytes + backupsBytes;

    return {
      database: {
        bytes: databaseBytes,
        dbBytes,
        pgDataBytes,
      },
      uploads: {
        bytes: uploadScan.totalBytes,
        fileCount: uploadScan.allFiles.length,
        orphanCount: uploadScan.orphans.length,
        orphanBytes: uploadScan.orphanBytes,
      },
      logs: {
        bytes: logsBytes,
        fileCount: logFiles.length,
      },
      backups: {
        bytes: backupsBytes,
        fileCount: allBackupFiles.length,
      },
      staleDbRows,
      totalBytes,
    };
  }

  async runSafeCleanup(
    user: AuthenticatedUser,
    opts: {
      cleanLogs?: boolean;
      cleanOrphanUploads?: boolean;
      cleanOldDbHistory?: boolean;
    },
  ) {
    this.assertCanManageSystem(user);
    const cleanLogs = opts.cleanLogs !== false;
    const cleanOrphanUploads = opts.cleanOrphanUploads !== false;
    const cleanOldDbHistory = opts.cleanOldDbHistory !== false;

    const dataDir = path.resolve(process.cwd(), '../../data');
    const logsDir = path.join(dataDir, 'logs');
    const uploadsDir = this.attachments.getRuntimeInfo().localDir;

    let freedBytes = 0;
    let deletedLogsCount = 0;
    let deletedOrphanUploadsCount = 0;
    let purgedDbRows = 0;
    let vacuumed = false;

    // 1. Clean Logs (safely truncate or remove, gracefully skipping locked handles)
    if (cleanLogs) {
      const logFiles = await this.walkDirectory(logsDir);
      for (const lf of logFiles) {
        if (!lf.fullPath.toLowerCase().endsWith('.log')) continue;
        if (lf.size === 0) continue;
        try {
          await fs.truncate(lf.fullPath, 0);
          freedBytes += lf.size;
          deletedLogsCount += 1;
        } catch {
          try {
            await fs.unlink(lf.fullPath);
            freedBytes += lf.size;
            deletedLogsCount += 1;
          } catch {
            // Gracefully skip locked Windows log file
          }
        }
      }
    }

    // 2. Clean Orphan Uploads (strictly unreferenced AND older than 10 minutes)
    if (cleanOrphanUploads) {
      const scan = await this.findOrphanUploadFiles(uploadsDir);
      for (const orphan of scan.orphans) {
        try {
          await fs.unlink(orphan.fullPath);
          freedBytes += orphan.size;
          deletedOrphanUploadsCount += 1;
        } catch {
          // ignore locked/vanished
        }
      }
    }

    // 3. Clean > 30-day DB history & soft-deleted trash bases + PostgreSQL VACUUM (ANALYZE)
    if (cleanOldDbHistory) {
      const historyTables = await this.getExistingHistoryTables();
      for (const ht of historyTables) {
        try {
          const deleted = await this.db
            .meta(ht.table)
            .whereRaw(`"${ht.tsCol}" < NOW() - INTERVAL '30 days'`)
            .del();
          purgedDbRows += Number(deleted || 0);
        } catch {
          // ignore optional table errors
        }
      }

      try {
        const purgedBases = await this.db
          .meta('bases')
          .whereNotNull('deleted_at')
          .whereRaw(`deleted_at < NOW() - INTERVAL '30 days'`)
          .del();
        purgedDbRows += Number(purgedBases || 0);
      } catch {
        // ignore
      }

      try {
        await this.db.knex.raw('VACUUM (ANALYZE)');
        vacuumed = true;
      } catch (err: any) {
        this.logger.warn(`PostgreSQL VACUUM warning: ${err?.message}`);
      }
    }

    const updatedStats = await this.getStorageStats(user);
    return {
      ok: true,
      freedBytes,
      deletedLogsCount,
      deletedOrphanUploadsCount,
      purgedDbRows,
      vacuumed,
      updatedStats,
    };
  }
}
