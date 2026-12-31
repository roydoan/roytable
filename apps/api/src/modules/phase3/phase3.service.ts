import * as crypto from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import {
  calculateTimelineUtilization,
  computeGanttCascadeShifts,
  diffDaysUtc,
  formatIsoDate,
  generateShortId,
  parseIsoDate,
  slugify,
  UITypes,
  validateFormSubmission,
  type FormViewMeta,
  type GanttRescheduleResponse,
  type TimelineMetaConfig,
  type TimelineUtilizationResult,
} from '@nc/shared';
import { DatabaseService } from '../../database/database.service';
import { BasesService } from '../bases/bases.service';
import { CollaborationService } from '../collaboration/collaboration.service';
import { RecordsService } from '../records/records.service';

@Injectable()
export class Phase3Service {
  constructor(
    private readonly db: DatabaseService,
    private readonly basesService: BasesService,
    private readonly recordsService: RecordsService,
    private readonly collaboration: CollaborationService,
  ) {}

  private shareTokenSecret(): string {
    return process.env.JWT_SECRET || 'nc-local-erp-share-secret';
  }

  private signShareToken(scope: 'view' | 'base', shareId: string): string {
    const exp = Date.now() + 24 * 60 * 60 * 1000;
    const payload = `${scope}:${shareId}:${exp}`;
    const sig = crypto
      .createHmac('sha256', this.shareTokenSecret())
      .update(payload)
      .digest('hex');
    return Buffer.from(`${payload}:${sig}`, 'utf8').toString('base64url');
  }

  private verifyShareToken(token: string | undefined, scope: 'view' | 'base', shareId: string): boolean {
    if (!token) return false;
    try {
      const decoded = Buffer.from(token, 'base64url').toString('utf8');
      const [s, id, expStr, sig] = decoded.split(':');
      if (s !== scope || id !== shareId || !expStr || !sig) return false;
      if (Number(expStr) < Date.now()) return false;
      const expected = crypto
        .createHmac('sha256', this.shareTokenSecret())
        .update(`${s}:${id}:${expStr}`)
        .digest('hex');
      if (sig.length !== expected.length) return false;
      return crypto.timingSafeEqual(Buffer.from(sig, 'utf8'), Buffer.from(expected, 'utf8'));
    } catch {
      return false;
    }
  }

  private async verifyShareAccess(
    share: any,
    scope: 'view' | 'base',
    creds: { password?: string; shareToken?: string },
    titleForChallenge: string,
    typeForChallenge?: string,
  ): Promise<void> {
    if (!share || !share.is_active) {
      throw new NotFoundException('Shared link not found or disabled');
    }
    if (!share.password_hash) return;

    if (this.verifyShareToken(creds.shareToken, scope, share.id)) {
      return;
    }

    if (creds.password) {
      const ok = await bcrypt.compare(creds.password, share.password_hash);
      if (ok) return;
    }

    throw new UnauthorizedException({
      statusCode: 401,
      message: 'Password required to access this shared link',
      requiresPassword: true,
      title: titleForChallenge,
      type: typeForChallenge,
    });
  }

  private async authorizeTable(tableId: string, userId: string) {
    const table = await this.db.meta('tables').where({ id: tableId }).first();
    if (!table) throw new NotFoundException('Table not found');
    const base = await this.basesService.getById(table.base_id, userId);
    return { table, base };
  }

  private async authorizeView(viewId: string, userId: string) {
    const view = await this.db.meta('views').where({ id: viewId }).first();
    if (!view) throw new NotFoundException('View not found');
    const { table, base } = await this.authorizeTable(view.table_id, userId);
    if (view.lock_type === 'personal' && view.owner_user_id && view.owner_user_id !== userId) {
      throw new ForbiddenException('This personal view is private to its owner');
    }
    return { view, table, base };
  }

  // ==========================================================================
  // M3.1 — TIMELINE RESOURCE ALLOCATION / UTILIZATION
  // ==========================================================================

  async computeTimelineUtilization(
    viewId: string,
    user: { id: string; email: string; display_name: string },
    body: {
      startDateField?: string;
      endDateField?: string;
      resourceField?: string;
      effortField?: string;
      rangeStart?: string;
      rangeEnd?: string;
      granularity?: 'day' | 'week' | 'month';
      workingDays?: number[];
      hoursPerDay?: number;
      splitSharedTasks?: boolean;
      timeOff?: {
        tableId: string;
        resourceField: string;
        startDateField: string;
        endDateField: string;
        hoursField?: string;
      } | null;
    } = {},
  ): Promise<TimelineUtilizationResult> {
    const { view, table } = await this.authorizeView(viewId, user.id);
    const fields = await this.db.meta('fields').where({ table_id: table.id }).orderBy('order_index', 'asc');
    const tlMeta: TimelineMetaConfig = view.meta_json?.timeline || {};

    const resolveFieldTitle = (idOrTitle?: string | null, fallbackPredicate?: (f: any) => boolean) => {
      if (idOrTitle) {
        const match = fields.find((f: any) => f.id === idOrTitle || f.title === idOrTitle || f.column_name === idOrTitle);
        if (match) return match.title;
        return idOrTitle;
      }
      if (fallbackPredicate) {
        const found = fields.find(fallbackPredicate);
        if (found) return found.title;
      }
      return null;
    };

    const dateFields = fields.filter((f: any) => f.uidt === UITypes.Date || f.uidt === UITypes.DateTime);
    const startDateField =
      resolveFieldTitle(body.startDateField || tlMeta.startDateFieldId) ||
      dateFields[0]?.title ||
      'Start Date';
    const endDateField =
      resolveFieldTitle(body.endDateField || tlMeta.endDateFieldId) ||
      dateFields[1]?.title ||
      dateFields[0]?.title ||
      startDateField;
    const resourceField =
      resolveFieldTitle(body.resourceField || tlMeta.resourceFieldId, (f) =>
        [UITypes.User, UITypes.SingleSelect, UITypes.MultiSelect, UITypes.LinkToAnotherRecord].includes(f.uidt),
      ) ||
      fields[0]?.title ||
      'Assignee';
    const effortField = resolveFieldTitle(
      body.effortField !== undefined ? body.effortField : tlMeta.effortFieldId,
      (f) => [UITypes.Number, UITypes.Decimal, UITypes.Duration].includes(f.uidt),
    );

    const viewData = await this.recordsService.listByView(table.base_id, table.id, viewId, user, {
      offset: 0,
      limit: 2000,
    });

    // Optional Time-Off linked table lookup
    const timeOffCfg = body.timeOff !== undefined ? body.timeOff : tlMeta.timeOff;
    let timeOffRecords: Array<{
      resource: unknown;
      startDate: unknown;
      endDate: unknown;
      hours?: number | null;
    }> = [];

    if (timeOffCfg && timeOffCfg.tableId) {
      const toRes = await this.recordsService.list(table.base_id, timeOffCfg.tableId, user.id, {
        offset: 0,
        limit: 1000,
      });
      timeOffRecords = toRes.records.map((r) => ({
        resource: r[timeOffCfg.resourceField],
        startDate: r[timeOffCfg.startDateField],
        endDate: r[timeOffCfg.endDateField] || r[timeOffCfg.startDateField],
        hours: timeOffCfg.hoursField ? Number(r[timeOffCfg.hoursField]) : null,
      }));
    }

    return calculateTimelineUtilization({
      records: viewData.records,
      startDateField,
      endDateField,
      resourceField,
      effortField,
      rangeStart: body.rangeStart,
      rangeEnd: body.rangeEnd,
      granularity: body.granularity || 'week',
      workingDays: body.workingDays ?? tlMeta.workingDays ?? [1, 2, 3, 4, 5],
      hoursPerDay: body.hoursPerDay ?? tlMeta.hoursPerDay ?? 8,
      splitSharedTasks: body.splitSharedTasks ?? tlMeta.splitSharedTasks ?? true,
      timeOffRecords,
    });
  }

  // ==========================================================================
  // M3.2 — GANTT DATE DEPENDENCIES & AUTO-CASCADE ENGINE
  // ==========================================================================

  async getDateDependencyConfig(tableId: string, userId: string) {
    await this.authorizeTable(tableId, userId);
    const cfg = await this.db.meta('table_date_dependencies').where({ table_id: tableId }).first();
    if (cfg) return cfg;

    // Return smart default derived from table date fields
    const fields = await this.db.meta('fields').where({ table_id: tableId }).orderBy('order_index', 'asc');
    const dateFields = fields.filter((f: any) => f.uidt === UITypes.Date || f.uidt === UITypes.DateTime);
    const numFields = fields.filter((f: any) => [UITypes.Number, UITypes.Decimal, UITypes.Duration].includes(f.uidt));
    const boolFields = fields.filter((f: any) => f.uidt === UITypes.Checkbox);

    return {
      table_id: tableId,
      start_date_field_id: dateFields[0]?.id || null,
      end_date_field_id: dateFields[1]?.id || dateFields[0]?.id || null,
      duration_field_id: numFields[0]?.id || null,
      predecessor_field_id: null,
      milestone_field_id: boolFields[0]?.id || null,
      dependency_type: 'FS',
      skip_weekends: false,
      holiday_dates: [],
      is_enabled: false,
    };
  }

  async upsertDateDependencyConfig(tableId: string, userId: string, dto: Record<string, any>) {
    await this.authorizeTable(tableId, userId);
    const existing = await this.db.meta('table_date_dependencies').where({ table_id: tableId }).first();

    const holidayDates = Array.isArray(dto.holiday_dates)
      ? dto.holiday_dates.map((s: any) => String(s || '').trim()).filter((s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s))
      : Array.isArray(existing?.holiday_dates)
        ? existing.holiday_dates
        : [];

    const payload = {
      start_date_field_id: dto.start_date_field_id ?? existing?.start_date_field_id ?? null,
      end_date_field_id: dto.end_date_field_id ?? existing?.end_date_field_id ?? null,
      duration_field_id: dto.duration_field_id ?? existing?.duration_field_id ?? null,
      predecessor_field_id: dto.predecessor_field_id ?? existing?.predecessor_field_id ?? null,
      milestone_field_id: dto.milestone_field_id ?? existing?.milestone_field_id ?? null,
      dependency_type: dto.dependency_type || existing?.dependency_type || 'FS',
      skip_weekends: dto.skip_weekends ?? existing?.skip_weekends ?? false,
      holiday_dates: JSON.stringify(holidayDates),
      is_enabled: dto.is_enabled ?? existing?.is_enabled ?? true,
      updated_at: new Date(),
    };

    if (existing) {
      const [updated] = await this.db
        .meta('table_date_dependencies')
        .where({ id: existing.id })
        .update(payload)
        .returning('*');
      return updated;
    }

    const [created] = await this.db
      .meta('table_date_dependencies')
      .insert({
        id: generateShortId('depcfg'),
        table_id: tableId,
        ...payload,
      })
      .returning('*');
    return created;
  }

  async listTaskDependencies(tableId: string, userId: string) {
    await this.authorizeTable(tableId, userId);
    return this.db
      .meta('task_dependencies')
      .where({ table_id: tableId })
      .orderBy('created_at', 'asc');
  }

  async createTaskDependency(
    tableId: string,
    userId: string,
    dto: {
      predecessor_row_id: string | number;
      successor_row_id: string | number;
      type?: 'FS' | 'SS' | 'FF' | 'SF';
      lag_days?: number;
    },
  ) {
    await this.authorizeTable(tableId, userId);
    const predId = String(dto.predecessor_row_id);
    const succId = String(dto.successor_row_id);
    if (!predId || !succId) {
      throw new BadRequestException('predecessor_row_id and successor_row_id are required');
    }
    if (predId === succId) {
      throw new BadRequestException('A task cannot depend on itself');
    }

    const existing = await this.db
      .meta('task_dependencies')
      .where({ table_id: tableId, predecessor_row_id: predId, successor_row_id: succId })
      .first();
    if (existing) {
      const [updated] = await this.db
        .meta('task_dependencies')
        .where({ id: existing.id })
        .update({
          type: dto.type || existing.type || 'FS',
          lag_days: dto.lag_days !== undefined ? Number(dto.lag_days) : existing.lag_days,
        })
        .returning('*');
      return updated;
    }

    const [created] = await this.db
      .meta('task_dependencies')
      .insert({
        id: generateShortId('tdep'),
        table_id: tableId,
        predecessor_row_id: predId,
        successor_row_id: succId,
        type: dto.type || 'FS',
        lag_days: Number(dto.lag_days || 0),
      })
      .returning('*');
    return created;
  }

  async deleteTaskDependency(depId: string, userId: string) {
    const existing = await this.db.meta('task_dependencies').where({ id: depId }).first();
    if (!existing) throw new NotFoundException('Task dependency not found');
    await this.authorizeTable(existing.table_id, userId);
    await this.db.meta('task_dependencies').where({ id: depId }).del();
    return { deleted: true, id: depId };
  }

  async rescheduleGanttTask(
    tableId: string,
    userId: string,
    dto: {
      rowId: string | number;
      startDate: string;
      endDate: string;
      startDateField?: string;
      endDateField?: string;
      durationField?: string;
      skipWeekends?: boolean;
      strictMode?: boolean;
    },
  ): Promise<GanttRescheduleResponse> {
    const { table } = await this.authorizeTable(tableId, userId);
    const fields = await this.db.meta('fields').where({ table_id: tableId }).orderBy('order_index', 'asc');
    const depConfig = await this.getDateDependencyConfig(tableId, userId);

    const resolveField = (idOrTitle?: string | null) =>
      idOrTitle
        ? fields.find((f: any) => f.id === idOrTitle || f.title === idOrTitle || f.column_name === idOrTitle)
        : null;

    const startField = resolveField(dto.startDateField || depConfig.start_date_field_id);
    const endField = resolveField(dto.endDateField || depConfig.end_date_field_id) || startField;
    const durationField = resolveField(dto.durationField || depConfig.duration_field_id);

    if (!startField || !endField) {
      throw new BadRequestException('Start Date and End Date fields must be configured for Gantt scheduling');
    }

    const sDate = parseIsoDate(dto.startDate);
    const eDate = parseIsoDate(dto.endDate) || sDate;
    if (!sDate || !eDate) {
      throw new BadRequestException('Valid ISO startDate and endDate are required');
    }

    const normStart = formatIsoDate(sDate);
    const normEnd = formatIsoDate(eDate);
    const primaryDuration = Math.max(0, diffDaysUtc(sDate, eDate));

    // 1. Update primary task
    const primaryPatch: Record<string, any> = {
      [startField.title]: normStart,
      [endField.title]: normEnd,
    };
    if (durationField && !durationField.is_computed) {
      primaryPatch[durationField.title] = primaryDuration;
    }

    const primaryRecord = await this.recordsService.update(
      table.base_id,
      tableId,
      dto.rowId,
      userId,
      primaryPatch,
    );

    // 2. Auto-cascade downstream tasks if Date Dependencies enabled
    const cascadedRecords: any[] = [];
    let shifts: any[] = [];

    if (depConfig.is_enabled !== false) {
      const [allRes, deps] = await Promise.all([
        this.recordsService.list(table.base_id, tableId, userId, { offset: 0, limit: 2000 }),
        this.db.meta('task_dependencies').where({ table_id: tableId }),
      ]);

      shifts = computeGanttCascadeShifts({
        records: allRes.records,
        dependencies: deps,
        startDateField: startField.title,
        endDateField: endField.title,
        movedRowId: dto.rowId,
        newStartDate: normStart,
        newEndDate: normEnd,
        skipWeekends: dto.skipWeekends ?? Boolean(depConfig.skip_weekends),
        holidayDates: Array.isArray(depConfig.holiday_dates) ? depConfig.holiday_dates : [],
        strictMode: Boolean(dto.strictMode),
      });

      for (const sh of shifts) {
        const patch: Record<string, any> = {
          [startField.title]: sh.newStart,
          [endField.title]: sh.newEnd,
        };
        if (durationField && !durationField.is_computed) {
          patch[durationField.title] = sh.durationDays;
        }
        const updated = await this.recordsService.update(
          table.base_id,
          tableId,
          sh.rowId,
          userId,
          patch,
        );
        cascadedRecords.push(updated);
      }
    }

    return {
      primaryRecord,
      cascadedRecords,
      shifts,
      cascadedCount: cascadedRecords.length,
    };
  }

  // ==========================================================================
  // M3.4 — FORM VIEW SUBMISSION, VALIDATION, SCHEDULE & EMAIL HOOK
  // ==========================================================================

  private enforceFormSchedule(formMeta: FormViewMeta): void {
    const sched = formMeta?.schedule;
    if (!sched || !sched.enabled) return;
    const now = Date.now();
    if (sched.openAt) {
      const openMs = new Date(sched.openAt).getTime();
      if (!Number.isNaN(openMs) && now < openMs) {
        throw new ForbiddenException(sched.closedMessage || 'This form is not open for submissions yet.');
      }
    }
    if (sched.closeAt) {
      const closeMs = new Date(sched.closeAt).getTime();
      if (!Number.isNaN(closeMs) && now > closeMs) {
        throw new ForbiddenException(sched.closedMessage || 'This form is now closed for submissions.');
      }
    }
  }

  async submitFormByViewId(
    viewId: string,
    values: Record<string, any>,
    actorUserId?: string,
  ) {
    const view = await this.db.meta('views').where({ id: viewId }).first();
    if (!view) throw new NotFoundException('Form view not found');
    const table = await this.db.meta('tables').where({ id: view.table_id }).first();
    if (!table) throw new NotFoundException('Table not found');
    const base = await this.db.meta('bases').where({ id: table.base_id }).first();
    if (!base) throw new NotFoundException('Base not found');

    const formMeta: FormViewMeta = view.meta_json?.form || {};
    this.enforceFormSchedule(formMeta);

    const [fields, viewFields] = await Promise.all([
      this.db.meta('fields').where({ table_id: table.id }).orderBy('order_index', 'asc'),
      this.db.meta('view_fields').where({ view_id: viewId }).orderBy('order_index', 'asc'),
    ]);

    // Validate conditional visibility + field input validation rules
    const validation = validateFormSubmission(fields, viewFields, values || {});
    if (!validation.valid) {
      throw new BadRequestException({
        statusCode: 400,
        message: 'Form validation failed',
        fieldErrors: validation.fieldErrors,
      });
    }

    // Only accept values for visible form fields
    const visibleSet = new Set(validation.visibleFieldIds);
    const writePayload: Record<string, any> = {};
    for (const f of fields) {
      if (!visibleSet.has(f.id)) continue;
      if (values && values[f.title] !== undefined) {
        writePayload[f.title] = values[f.title];
      } else if (values && values[f.column_name] !== undefined) {
        writePayload[f.title] = values[f.column_name];
      }
    }

    const effectiveUserId = actorUserId || view.owner_user_id || base.created_by;
    const record = (await this.recordsService.create(
      table.base_id,
      table.id,
      effectiveUserId,
      writePayload,
    )) as any;

    // Email Response Hook
    let emailHookStatus: string | null = null;
    if (formMeta.emailHook?.enabled && formMeta.emailHook.toEmail) {
      const subject = (formMeta.emailHook.subjectTemplate || `New submission: ${view.title}`).replace(
        /\{\{\s*([^}]+)\s*\}\}/g,
        (_m, key) => String(writePayload[key.trim()] ?? ''),
      );
      await this.db.meta('form_email_logs').insert({
        id: generateShortId('fmail'),
        view_id: viewId,
        row_id: String(record.id),
        to_email: formMeta.emailHook.toEmail,
        subject,
        payload_json: {
          to: formMeta.emailHook.toEmail,
          subject,
          fields: formMeta.emailHook.includeFields !== false ? writePayload : undefined,
          submittedAt: new Date().toISOString(),
        },
        status: process.env.SMTP_HOST ? 'dispatched' : 'logged_local',
      });

      if (effectiveUserId) {
        await this.collaboration.createNotification(effectiveUserId, base.workspace_id, 'form_submission', {
          viewId,
          viewTitle: view.title,
          tableId: table.id,
          rowId: record.id,
          toEmail: formMeta.emailHook.toEmail,
          subject,
        });
      }
      emailHookStatus = process.env.SMTP_HOST ? 'dispatched' : 'logged_local';
    }

    return {
      submitted: true,
      record,
      successMessage: formMeta.successMessage || 'Thank you! Your response has been recorded.',
      redirectUrl: formMeta.redirectUrl || null,
      redirectDelaySeconds: formMeta.redirectDelaySeconds ?? 2,
      emailHookStatus,
    };
  }

  async listFormEmailLogs(viewId: string, userId: string) {
    await this.authorizeView(viewId, userId);
    return this.db
      .meta('form_email_logs')
      .where({ view_id: viewId })
      .orderBy('created_at', 'desc')
      .limit(100);
  }

  // ==========================================================================
  // M3.5 — PUBLIC SHARING (VIEWS & BASES) WITH PASSWORD & CUSTOM SLUG
  // ==========================================================================

  private sanitizeShare(row: any) {
    if (!row) return null;
    const { password_hash, ...rest } = row;
    return {
      ...rest,
      has_password: Boolean(password_hash),
    };
  }

  async getSharedView(viewId: string, userId: string) {
    await this.authorizeView(viewId, userId);
    const row = await this.db.meta('shared_views').where({ view_id: viewId }).first();
    return this.sanitizeShare(row);
  }

  async upsertSharedView(
    viewId: string,
    userId: string,
    dto: {
      custom_slug?: string | null;
      password?: string | null;
      clear_password?: boolean;
      allow_export?: boolean;
      is_active?: boolean;
      meta_json?: Record<string, any>;
    },
  ) {
    await this.authorizeView(viewId, userId);
    const existing = await this.db.meta('shared_views').where({ view_id: viewId }).first();

    let normalizedSlug: string | null | undefined = undefined;
    if (dto.custom_slug !== undefined) {
      normalizedSlug = dto.custom_slug && dto.custom_slug.trim() ? slugify(dto.custom_slug) : null;
      if (normalizedSlug) {
        const conflict = await this.db
          .meta('shared_views')
          .where({ custom_slug: normalizedSlug })
          .whereNot({ view_id: viewId })
          .first();
        if (conflict) {
          throw new ConflictException(`Custom slug "${normalizedSlug}" is already in use`);
        }
      }
    }

    let passwordHash: string | null | undefined = undefined;
    if (dto.clear_password) {
      passwordHash = null;
    } else if (dto.password !== undefined) {
      passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : null;
    }

    if (existing) {
      const patch: Record<string, any> = { updated_at: new Date() };
      if (normalizedSlug !== undefined) patch.custom_slug = normalizedSlug;
      if (passwordHash !== undefined) patch.password_hash = passwordHash;
      if (dto.allow_export !== undefined) patch.allow_export = dto.allow_export;
      if (dto.is_active !== undefined) patch.is_active = dto.is_active;
      if (dto.meta_json !== undefined) patch.meta_json = { ...(existing.meta_json || {}), ...dto.meta_json };

      const [updated] = await this.db
        .meta('shared_views')
        .where({ id: existing.id })
        .update(patch)
        .returning('*');
      return this.sanitizeShare(updated);
    }

    const [created] = await this.db
      .meta('shared_views')
      .insert({
        id: generateShortId('shv'),
        view_id: viewId,
        custom_slug: normalizedSlug ?? null,
        uuid: crypto.randomUUID(),
        password_hash: passwordHash ?? null,
        allow_export: dto.allow_export ?? true,
        is_active: dto.is_active ?? true,
        meta_json: dto.meta_json || {},
      })
      .returning('*');
    return this.sanitizeShare(created);
  }

  async deleteSharedView(viewId: string, userId: string) {
    await this.authorizeView(viewId, userId);
    await this.db.meta('shared_views').where({ view_id: viewId }).del();
    return { deleted: true, view_id: viewId };
  }

  async getSharedBase(baseId: string, userId: string) {
    await this.basesService.getById(baseId, userId);
    const row = await this.db.meta('shared_bases').where({ base_id: baseId }).first();
    return this.sanitizeShare(row);
  }

  async upsertSharedBase(
    baseId: string,
    userId: string,
    dto: {
      custom_slug?: string | null;
      password?: string | null;
      clear_password?: boolean;
      is_active?: boolean;
      meta_json?: Record<string, any>;
    },
  ) {
    await this.basesService.getById(baseId, userId);
    const existing = await this.db.meta('shared_bases').where({ base_id: baseId }).first();

    let normalizedSlug: string | null | undefined = undefined;
    if (dto.custom_slug !== undefined) {
      normalizedSlug = dto.custom_slug && dto.custom_slug.trim() ? slugify(dto.custom_slug) : null;
      if (normalizedSlug) {
        const conflict = await this.db
          .meta('shared_bases')
          .where({ custom_slug: normalizedSlug })
          .whereNot({ base_id: baseId })
          .first();
        if (conflict) {
          throw new ConflictException(`Custom base slug "${normalizedSlug}" is already in use`);
        }
      }
    }

    let passwordHash: string | null | undefined = undefined;
    if (dto.clear_password) {
      passwordHash = null;
    } else if (dto.password !== undefined) {
      passwordHash = dto.password ? await bcrypt.hash(dto.password, 10) : null;
    }

    if (existing) {
      const patch: Record<string, any> = { updated_at: new Date() };
      if (normalizedSlug !== undefined) patch.custom_slug = normalizedSlug;
      if (passwordHash !== undefined) patch.password_hash = passwordHash;
      if (dto.is_active !== undefined) patch.is_active = dto.is_active;
      if (dto.meta_json !== undefined) patch.meta_json = { ...(existing.meta_json || {}), ...dto.meta_json };

      const [updated] = await this.db
        .meta('shared_bases')
        .where({ id: existing.id })
        .update(patch)
        .returning('*');
      return this.sanitizeShare(updated);
    }

    const [created] = await this.db
      .meta('shared_bases')
      .insert({
        id: generateShortId('shb'),
        base_id: baseId,
        custom_slug: normalizedSlug ?? null,
        uuid: crypto.randomUUID(),
        password_hash: passwordHash ?? null,
        is_active: dto.is_active ?? true,
        meta_json: dto.meta_json || {},
      })
      .returning('*');
    return this.sanitizeShare(created);
  }

  async deleteSharedBase(baseId: string, userId: string) {
    await this.basesService.getById(baseId, userId);
    await this.db.meta('shared_bases').where({ base_id: baseId }).del();
    return { deleted: true, base_id: baseId };
  }

  // ---- PUBLIC UNAUTHENTICATED RESOLUTION ----

  private async findSharedViewByKey(slugOrUuid: string) {
    const share = await this.db
      .meta('shared_views')
      .where({ custom_slug: slugOrUuid })
      .orWhere({ uuid: slugOrUuid })
      .first();
    if (!share || !share.is_active) {
      throw new NotFoundException('Shared view not found');
    }
    const view = await this.db.meta('views').where({ id: share.view_id }).first();
    if (!view) throw new NotFoundException('View not found');
    const table = await this.db.meta('tables').where({ id: view.table_id }).first();
    if (!table) throw new NotFoundException('Table not found');
    return { share, view, table };
  }

  async authenticatePublicView(slugOrUuid: string, password: string) {
    const { share, view } = await this.findSharedViewByKey(slugOrUuid);
    if (share.password_hash) {
      const ok = await bcrypt.compare(password || '', share.password_hash);
      if (!ok) {
        throw new UnauthorizedException('Invalid share password');
      }
    }
    return {
      authenticated: true,
      shareToken: this.signShareToken('view', share.id),
      viewId: view.id,
      title: view.title,
      type: view.type,
    };
  }

  async getPublicView(
    slugOrUuid: string,
    creds: { password?: string; shareToken?: string },
  ) {
    const { share, view, table } = await this.findSharedViewByKey(slugOrUuid);
    await this.verifyShareAccess(share, 'view', creds, view.title, view.type);

    const [fields, viewFields] = await Promise.all([
      this.db.meta('fields').where({ table_id: table.id }).orderBy('order_index', 'asc'),
      this.db.meta('view_fields').where({ view_id: view.id }).orderBy('order_index', 'asc'),
    ]);

    return {
      share: this.sanitizeShare(share),
      view: {
        id: view.id,
        table_id: view.table_id,
        title: view.title,
        type: view.type,
        row_height: view.row_height,
        meta_json: view.meta_json || {},
      },
      table: {
        id: table.id,
        base_id: table.base_id,
        title: table.title,
      },
      fields,
      viewFields,
    };
  }

  async getPublicViewRecords(
    slugOrUuid: string,
    creds: { password?: string; shareToken?: string },
    query: { offset?: number; limit?: number; search?: string } = {},
  ) {
    const { share, view, table } = await this.findSharedViewByKey(slugOrUuid);
    await this.verifyShareAccess(share, 'view', creds, view.title, view.type);

    if (view.type === 'form') {
      throw new ForbiddenException('Public Form views do not expose existing records');
    }

    const base = await this.db.meta('bases').where({ id: table.base_id }).first();
    const owner = await this.db
      .meta('users')
      .where({ id: view.owner_user_id || base?.created_by })
      .first();

    const syntheticUser = {
      id: owner?.id || base?.created_by || 'public',
      email: owner?.email || 'public@local.erp',
      display_name: owner?.display_name || 'Public Viewer',
    };

    return this.recordsService.listByView(table.base_id, table.id, view.id, syntheticUser, {
      offset: query.offset ?? 0,
      limit: query.limit ?? 500,
      search: query.search,
    });
  }

  async submitPublicForm(
    slugOrUuid: string,
    creds: { password?: string; shareToken?: string },
    values: Record<string, any>,
  ) {
    const { share, view } = await this.findSharedViewByKey(slugOrUuid);
    await this.verifyShareAccess(share, 'view', creds, view.title, view.type);
    if (view.type !== 'form') {
      throw new BadRequestException('Target shared view is not a Form view');
    }
    return this.submitFormByViewId(view.id, values);
  }

  private async findSharedBaseByKey(slugOrUuid: string) {
    const share = await this.db
      .meta('shared_bases')
      .where({ custom_slug: slugOrUuid })
      .orWhere({ uuid: slugOrUuid })
      .first();
    if (!share || !share.is_active) {
      throw new NotFoundException('Shared base not found');
    }
    const base = await this.db.meta('bases').where({ id: share.base_id }).whereNull('deleted_at').first();
    if (!base) throw new NotFoundException('Base not found');
    return { share, base };
  }

  async authenticatePublicBase(slugOrUuid: string, password: string) {
    const { share, base } = await this.findSharedBaseByKey(slugOrUuid);
    if (share.password_hash) {
      const ok = await bcrypt.compare(password || '', share.password_hash);
      if (!ok) {
        throw new UnauthorizedException('Invalid share password');
      }
    }
    return {
      authenticated: true,
      shareToken: this.signShareToken('base', share.id),
      baseId: base.id,
      title: base.title,
    };
  }

  async getPublicBase(
    slugOrUuid: string,
    creds: { password?: string; shareToken?: string },
  ) {
    const { share, base } = await this.findSharedBaseByKey(slugOrUuid);
    await this.verifyShareAccess(share, 'base', creds, base.title, 'base');

    const tables = await this.db
      .meta('tables')
      .where({ base_id: base.id, is_m2m_junction: false })
      .orderBy('order_index', 'asc');
    const tableIds = tables.map((t: any) => t.id);

    const [fields, views] = tableIds.length
      ? await Promise.all([
          this.db.meta('fields').whereIn('table_id', tableIds).orderBy('order_index', 'asc'),
          this.db
            .meta('views')
            .whereIn('table_id', tableIds)
            .whereNot({ lock_type: 'personal' })
            .orderBy('order_index', 'asc'),
        ])
      : [[], []];

    const owner = await this.db.meta('users').where({ id: base.created_by }).first();
    const syntheticUser = {
      id: owner?.id || base.created_by || 'public',
      email: owner?.email || 'public@local.erp',
      display_name: owner?.display_name || 'Public Viewer',
    };

    const enrichedTables = await Promise.all(
      tables.map(async (t: any) => {
        const tViews = views.filter((v: any) => v.table_id === t.id);
        const defaultView = tViews[0];
        let records: any[] = [];
        if (defaultView && defaultView.type !== 'form') {
          const dataRes = await this.recordsService.listByView(base.id, t.id, defaultView.id, syntheticUser, {
            offset: 0,
            limit: 100,
          });
          records = dataRes.records;
        }
        return {
          ...t,
          fields: fields.filter((f: any) => f.table_id === t.id),
          views: tViews,
          records,
        };
      }),
    );

    return {
      share: this.sanitizeShare(share),
      base: {
        id: base.id,
        title: base.title,
        color: base.color,
        icon: base.icon,
      },
      tables: enrichedTables,
    };
  }

  // ==========================================================================
  // M3.5 — BOOKMARKS
  // ==========================================================================

  async listBookmarks(userId: string, baseId?: string) {
    const q = this.db.meta('bookmarks').where({ user_id: userId });
    if (baseId) q.andWhere({ base_id: baseId });
    return q.orderBy('order_index', 'asc').orderBy('created_at', 'desc');
  }

  async createBookmark(
    userId: string,
    dto: {
      workspace_id?: string | null;
      base_id: string;
      entity_type: 'table' | 'view' | 'base';
      entity_id: string;
      title: string;
    },
  ) {
    await this.basesService.getById(dto.base_id, userId);
    const existing = await this.db
      .meta('bookmarks')
      .where({ user_id: userId, entity_type: dto.entity_type, entity_id: dto.entity_id })
      .first();
    if (existing) return existing;

    const maxRow = await this.db
      .meta('bookmarks')
      .where({ user_id: userId })
      .max<{ max: number | null }>('order_index as max')
      .first();

    const [created] = await this.db
      .meta('bookmarks')
      .insert({
        id: generateShortId('bmk'),
        user_id: userId,
        workspace_id: dto.workspace_id ?? null,
        base_id: dto.base_id,
        entity_type: dto.entity_type,
        entity_id: dto.entity_id,
        title: dto.title.trim(),
        order_index: Number(maxRow?.max || 0) + 1,
      })
      .returning('*');
    return created;
  }

  async deleteBookmark(id: string, userId: string) {
    const existing = await this.db.meta('bookmarks').where({ id, user_id: userId }).first();
    if (!existing) throw new NotFoundException('Bookmark not found');
    await this.db.meta('bookmarks').where({ id }).del();
    return { deleted: true, id };
  }

  // ==========================================================================
  // M3.5 — RECORD TEMPLATES
  // ==========================================================================

  async listTemplates(tableId: string, userId: string) {
    await this.authorizeTable(tableId, userId);
    return this.db
      .meta('record_templates')
      .where({ table_id: tableId })
      .orderBy('created_at', 'desc');
  }

  async createTemplate(
    tableId: string,
    userId: string,
    dto: { title: string; description?: string; values_json: Record<string, any> },
  ) {
    await this.authorizeTable(tableId, userId);
    if (!dto.title?.trim()) throw new BadRequestException('Template title is required');
    const [created] = await this.db
      .meta('record_templates')
      .insert({
        id: generateShortId('tpl'),
        table_id: tableId,
        title: dto.title.trim(),
        description: dto.description || null,
        values_json: dto.values_json || {},
        created_by: userId,
      })
      .returning('*');
    return created;
  }

  async updateTemplate(
    id: string,
    userId: string,
    dto: { title?: string; description?: string; values_json?: Record<string, any> },
  ) {
    const existing = await this.db.meta('record_templates').where({ id }).first();
    if (!existing) throw new NotFoundException('Record template not found');
    await this.authorizeTable(existing.table_id, userId);

    const patch: Record<string, any> = { updated_at: new Date() };
    if (dto.title !== undefined) patch.title = dto.title.trim();
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.values_json !== undefined) patch.values_json = dto.values_json;

    const [updated] = await this.db
      .meta('record_templates')
      .where({ id })
      .update(patch)
      .returning('*');
    return updated;
  }

  async deleteTemplate(id: string, userId: string) {
    const existing = await this.db.meta('record_templates').where({ id }).first();
    if (!existing) throw new NotFoundException('Record template not found');
    await this.authorizeTable(existing.table_id, userId);
    await this.db.meta('record_templates').where({ id }).del();
    return { deleted: true, id };
  }

  async applyTemplate(
    tableId: string,
    templateId: string,
    userId: string,
    overrides: Record<string, any> = {},
  ) {
    const { table } = await this.authorizeTable(tableId, userId);
    const tpl = await this.db
      .meta('record_templates')
      .where({ id: templateId, table_id: tableId })
      .first();
    if (!tpl) throw new NotFoundException('Record template not found');

    const tableFields = await this.db.meta('fields').where({ table_id: tableId });
    const fieldByKey = new Map<string, any>();
    for (const f of tableFields) {
      if (f.title) fieldByKey.set(String(f.title), f);
      if (f.column_name) fieldByKey.set(String(f.column_name), f);
    }

    const todayIso = new Date().toISOString().slice(0, 10);
    const resolvedTplValues: Record<string, any> = {};
    for (const [k, v] of Object.entries(tpl.values_json || {})) {
      resolvedTplValues[k] = v === '$TODAY' ? todayIso : v;
    }

    const skippedLockedFields: string[] = [];
    const filterUnlocked = (entries: Record<string, any>) => {
      const clean: Record<string, any> = {};
      for (const [k, v] of Object.entries(entries)) {
        const fld = fieldByKey.get(k);
        if (fld && (fld.is_computed || fld.is_system || fld.options_json?.readOnlyLock?.locked === true)) {
          if (!skippedLockedFields.includes(fld.title || k)) {
            skippedLockedFields.push(fld.title || k);
          }
          continue;
        }
        clean[k] = v;
      }
      return clean;
    };

    const { rowId, ...restOverrides } = overrides || {};
    if (rowId !== undefined && rowId !== null && rowId !== '') {
      // Apply template to an existing row: fill ONLY empty editable cells without failing on locked fields
      const existing = await this.recordsService.getOne(table.base_id, tableId, rowId, userId);
      const merged = filterUnlocked({ ...resolvedTplValues, ...restOverrides });
      const patch: Record<string, any> = {};
      for (const [k, v] of Object.entries(merged)) {
        const cur = existing?.[k];
        const isEmpty =
          cur === null ||
          cur === undefined ||
          cur === '' ||
          (Array.isArray(cur) && cur.length === 0);
        if (isEmpty && v !== undefined && v !== null && v !== '') {
          patch[k] = v;
        }
      }
      if (Object.keys(patch).length === 0) {
        return { ...existing, skippedLockedFields };
      }
      const updated = await this.recordsService.update(table.base_id, tableId, rowId, userId, patch);
      return { ...(updated as any), skippedLockedFields };
    }

    const payload = filterUnlocked({ ...resolvedTplValues, ...restOverrides });
    const created = await this.recordsService.create(table.base_id, tableId, userId, payload);
    return { ...(created as any), skippedLockedFields };
  }
}
