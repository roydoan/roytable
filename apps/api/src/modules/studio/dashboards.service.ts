import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DASHBOARD_WIDGET_TYPES,
  generateShortId,
  slugify,
  type DashboardDto,
  type DashboardWidgetDto,
  type DashboardWidgetQueryResult,
  type DashboardWidgetType,
} from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../database/database.service';
import { RecordsService } from '../records/records.service';
import { SecurityService } from '../security/security.service';

@Injectable()
export class DashboardsService {
  constructor(
    private readonly db: DatabaseService,
    private readonly security: SecurityService,
    private readonly recordsService: RecordsService,
  ) {}

  getWidgetCatalog() {
    return DASHBOARD_WIDGET_TYPES;
  }

  async listByBase(baseId: string, user: AuthenticatedUser): Promise<DashboardDto[]> {
    const ctx = await this.security.resolveBaseAccess(baseId, user);
    const rows = await this.db
      .meta('dashboards')
      .where({ base_id: baseId })
      .orderBy('updated_at', 'desc');
    const out: DashboardDto[] = [];
    for (const d of rows) {
      const perms = await this.security.resolveResourcePermissions(ctx, 'dashboard', d.id);
      if (perms.can_view) out.push(d);
    }
    return out;
  }

  async getById(dashboardId: string, user: AuthenticatedUser): Promise<DashboardDto> {
    const dsh = await this.db.meta('dashboards').where({ id: dashboardId }).first();
    if (!dsh) throw new NotFoundException('Dashboard not found');
    const ctx = await this.security.resolveBaseAccess(dsh.base_id, user);
    const perms = await this.security.resolveResourcePermissions(ctx, 'dashboard', dsh.id);
    if (!perms.can_view) throw new NotFoundException('Dashboard not accessible');

    const widgets = await this.db
      .meta('dashboard_widgets')
      .where({ dashboard_id: dashboardId })
      .orderBy('created_at', 'asc');
    return { ...dsh, widgets };
  }

  async create(
    baseId: string,
    user: AuthenticatedUser,
    dto: { title?: string; folder_id?: string | null; createSidebarSection?: boolean },
  ): Promise<DashboardDto> {
    await this.security.resolveBaseAccess(baseId, user);
    const id = generateShortId('dsh');
    const title = dto.title?.trim() || 'Untitled Dashboard';

    const [dsh] = await this.db
      .meta('dashboards')
      .insert({
        id,
        base_id: baseId,
        folder_id: dto.folder_id || null,
        title,
        slug: `${slugify(title)}-${id.slice(-4)}`,
        layout_json: {},
        created_by: user.id,
      })
      .returning('*');

    if (dto.createSidebarSection !== false) {
      await this.db
        .meta('sidebar_sections')
        .insert({
          id: generateShortId('sec'),
          base_id: baseId,
          parent_folder_id: dto.folder_id || null,
          entity_type: 'dashboard',
          entity_id: dsh.id,
          title: dsh.title,
          order_index: 510,
        })
        .catch(() => undefined);
    }

    return { ...dsh, widgets: [] };
  }

  async update(
    dashboardId: string,
    user: AuthenticatedUser,
    dto: { title?: string; layout_json?: Record<string, any>; is_public?: boolean; share_slug?: string },
  ): Promise<DashboardDto> {
    const existing = await this.getById(dashboardId, user);
    const nextTitle = dto.title !== undefined ? dto.title.trim() || existing.title : existing.title;
    const nextShareSlug =
      dto.share_slug !== undefined
        ? dto.share_slug.trim()
        : dto.is_public && !existing.share_slug
          ? `${slugify(nextTitle)}-${existing.id.slice(-6)}`
          : existing.share_slug;

    const [updated] = await this.db
      .meta('dashboards')
      .where({ id: dashboardId })
      .update({
        title: nextTitle,
        layout_json: dto.layout_json ?? existing.layout_json,
        is_public: dto.is_public !== undefined ? Boolean(dto.is_public) : existing.is_public,
        share_slug: nextShareSlug,
        updated_at: new Date(),
      })
      .returning('*');

    if (dto.title !== undefined) {
      await this.db
        .meta('sidebar_sections')
        .where({ entity_type: 'dashboard', entity_id: dashboardId })
        .update({ title: nextTitle })
        .catch(() => undefined);
    }

    return { ...updated, widgets: existing.widgets || [] };
  }

  async remove(dashboardId: string, user: AuthenticatedUser) {
    await this.getById(dashboardId, user);
    await this.db.meta('dashboards').where({ id: dashboardId }).delete();
    await this.db
      .meta('sidebar_sections')
      .where({ entity_type: 'dashboard', entity_id: dashboardId })
      .delete()
      .catch(() => undefined);
    return { deleted: true, id: dashboardId };
  }

  // ---- WIDGETS CRUD ----
  async createWidget(
    dashboardId: string,
    user: AuthenticatedUser,
    dto: {
      type: DashboardWidgetType;
      title?: string;
      description?: string | null;
      grid_pos_json?: { x: number; y: number; w: number; h: number };
      data_config_json?: Record<string, any>;
      appearance_json?: Record<string, any>;
    },
  ): Promise<DashboardWidgetDto> {
    await this.getById(dashboardId, user);
    const meta = DASHBOARD_WIDGET_TYPES.find((w) => w.type === dto.type) || DASHBOARD_WIDGET_TYPES[0];
    const countRow = await this.db
      .meta('dashboard_widgets')
      .where({ dashboard_id: dashboardId })
      .count('* as cnt')
      .first();
    const idx = Number(countRow?.cnt || 0);

    const [widget] = await this.db
      .meta('dashboard_widgets')
      .insert({
        id: generateShortId('wdg'),
        dashboard_id: dashboardId,
        type: dto.type,
        title: dto.title?.trim() || meta.label,
        description: dto.description || null,
        grid_pos_json: dto.grid_pos_json || {
          x: (idx * meta.defaultW) % 12,
          y: Math.floor((idx * meta.defaultW) / 12) * meta.defaultH,
          w: meta.defaultW,
          h: meta.defaultH,
        },
        data_config_json: dto.data_config_json || {},
        appearance_json: dto.appearance_json || {
          colorMode: 'default',
          color: '#3366FF',
          showValue: true,
          showLegend: true,
        },
      })
      .returning('*');
    return widget;
  }

  async updateWidget(
    widgetId: string,
    user: AuthenticatedUser,
    dto: {
      type?: DashboardWidgetType;
      title?: string;
      description?: string | null;
      grid_pos_json?: { x: number; y: number; w: number; h: number };
      data_config_json?: Record<string, any>;
      appearance_json?: Record<string, any>;
    },
  ): Promise<DashboardWidgetDto> {
    const existing = await this.db.meta('dashboard_widgets').where({ id: widgetId }).first();
    if (!existing) throw new NotFoundException('Widget not found');
    await this.getById(existing.dashboard_id, user);

    const [updated] = await this.db
      .meta('dashboard_widgets')
      .where({ id: widgetId })
      .update({
        type: dto.type ?? existing.type,
        title: dto.title !== undefined ? dto.title : existing.title,
        description: dto.description !== undefined ? dto.description : existing.description,
        grid_pos_json: dto.grid_pos_json ?? existing.grid_pos_json,
        data_config_json: dto.data_config_json ?? existing.data_config_json,
        appearance_json: dto.appearance_json ?? existing.appearance_json,
        updated_at: new Date(),
      })
      .returning('*');
    return updated;
  }

  async batchUpdateLayout(
    dashboardId: string,
    user: AuthenticatedUser,
    items: Array<{ id: string; x: number; y: number; w: number; h: number }>,
  ) {
    await this.getById(dashboardId, user);
    for (const item of items || []) {
      await this.db
        .meta('dashboard_widgets')
        .where({ id: item.id, dashboard_id: dashboardId })
        .update({
          grid_pos_json: { x: item.x, y: item.y, w: item.w, h: item.h },
          updated_at: new Date(),
        });
    }
    return { updated: (items || []).length };
  }

  async duplicateWidget(widgetId: string, user: AuthenticatedUser): Promise<DashboardWidgetDto> {
    const existing = await this.db.meta('dashboard_widgets').where({ id: widgetId }).first();
    if (!existing) throw new NotFoundException('Widget not found');
    const pos = existing.grid_pos_json || { x: 0, y: 0, w: 4, h: 4 };
    return this.createWidget(existing.dashboard_id, user, {
      type: existing.type,
      title: `${existing.title} (Copy)`,
      description: existing.description,
      grid_pos_json: { ...pos, y: pos.y + pos.h },
      data_config_json: existing.data_config_json,
      appearance_json: existing.appearance_json,
    });
  }

  async deleteWidget(widgetId: string, user: AuthenticatedUser) {
    const existing = await this.db.meta('dashboard_widgets').where({ id: widgetId }).first();
    if (!existing) throw new NotFoundException('Widget not found');
    await this.getById(existing.dashboard_id, user);
    await this.db.meta('dashboard_widgets').where({ id: widgetId }).delete();
    return { deleted: true, id: widgetId };
  }

  // ---- LIVE AGGREGATION QUERY ENGINE (HONORS PHASE 4 ACL & RLS!) ----
  async queryWidgetData(
    widgetId: string,
    user: AuthenticatedUser,
  ): Promise<DashboardWidgetQueryResult> {
    const widget = await this.db.meta('dashboard_widgets').where({ id: widgetId }).first();
    if (!widget) throw new NotFoundException('Widget not found');
    const dsh = await this.getById(widget.dashboard_id, user);
    return this.computeWidgetAggregation(dsh.base_id, widget, user);
  }

  async getPublicDashboard(shareSlug: string) {
    const dsh = await this.db
      .meta('dashboards')
      .where({ share_slug: shareSlug, is_public: true })
      .first();
    if (!dsh) throw new NotFoundException('Public dashboard not found');
    const widgets = await this.db
      .meta('dashboard_widgets')
      .where({ dashboard_id: dsh.id })
      .orderBy('created_at', 'asc');
    return { ...dsh, widgets };
  }

  async queryPublicWidgetData(shareSlug: string, widgetId: string): Promise<DashboardWidgetQueryResult> {
    const dsh = await this.db
      .meta('dashboards')
      .where({ share_slug: shareSlug, is_public: true })
      .first();
    if (!dsh) throw new NotFoundException('Public dashboard not found');
    const widget = await this.db
      .meta('dashboard_widgets')
      .where({ id: widgetId, dashboard_id: dsh.id })
      .first();
    if (!widget) throw new NotFoundException('Widget not found');

    const ownerUser: AuthenticatedUser = {
      id: dsh.created_by || 'public',
      email: 'public@local.erp',
      display_name: 'Public Viewer',
      is_super_admin: true,
      authType: 'jwt',
    };
    return this.computeWidgetAggregation(dsh.base_id, widget, ownerUser);
  }

  private computeAggregate(values: any[], agg: string): number {
    if (agg === 'count') return values.length;
    if (agg === 'empty') return values.filter((v) => v === null || v === undefined || v === '').length;
    if (agg === 'filled') return values.filter((v) => v !== null && v !== undefined && v !== '').length;

    const nums = values
      .map((v) => (typeof v === 'number' ? v : Number(v)))
      .filter((n) => !Number.isNaN(n));
    if (nums.length === 0) return 0;

    switch (agg) {
      case 'sum':
        return nums.reduce((a, b) => a + b, 0);
      case 'avg':
        return Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 100) / 100;
      case 'min':
        return Math.min(...nums);
      case 'max':
        return Math.max(...nums);
      default:
        return nums.reduce((a, b) => a + b, 0);
    }
  }

  private async computeWidgetAggregation(
    baseId: string,
    widget: DashboardWidgetDto,
    actor: AuthenticatedUser,
  ): Promise<DashboardWidgetQueryResult> {
    const cfg = widget.data_config_json || {};
    if (widget.type === 'text' || widget.type === 'iframe' || !cfg.tableId) {
      return { widgetId: widget.id, type: widget.type, totalRecords: 0 };
    }

    const res = await this.recordsService.list(baseId, cfg.tableId, actor, {
      offset: 0,
      limit: 5000,
    });
    const records = res.records || [];

    // 1. Number / KPI Widget
    if (widget.type === 'number') {
      const displayMode = cfg.displayMode || 'count'; // 'count' | 'summary'
      const field = cfg.summaryField || cfg.yField;
      const agg = displayMode === 'count' ? 'count' : cfg.aggregation || 'sum';
      const vals = field ? records.map((r) => r[field]) : records;
      const kpiValue = this.computeAggregate(vals, agg);
      return {
        widgetId: widget.id,
        type: 'number',
        totalRecords: records.length,
        kpiValue,
      };
    }

    // 2. Scatter Plot (numeric X vs Y pairs)
    if (widget.type === 'scatter') {
      const xField = cfg.xField;
      const yField = cfg.yField || cfg.ySeries?.[0]?.field;
      const pts: Array<[number, number]> = [];
      for (const r of records) {
        const xv = Number(r[xField]);
        const yv = Number(r[yField]);
        if (!Number.isNaN(xv) && !Number.isNaN(yv)) pts.push([xv, yv]);
      }
      return {
        widgetId: widget.id,
        type: 'scatter',
        totalRecords: records.length,
        series: [{ name: `${xField || 'X'} vs ${yField || 'Y'}`, data: pts }],
      };
    }

    // 2b. Pivot Table (Row x Column matrix with Row/Col/Grand totals)
    if (widget.type === 'pivot') {
      const rowField = cfg.rowField || cfg.xField || '';
      const colField = cfg.colField || cfg.splitByField || '';
      const metric = cfg.aggregation || 'count'; // count | sum | avg | min | max
      const summaryField = cfg.summaryField || cfg.yField || '';
      const normalizeGroupVal = (raw: any): string => {
        if (raw === null || raw === undefined || raw === '') return '(Empty)';
        if (Array.isArray(raw)) {
          if (raw.length === 0) return '(Empty)';
          const first = raw[0];
          return typeof first === 'object' && first ? String(first.title || first.name || first.id) : String(first);
        }
        if (typeof raw === 'object') return String(raw.title || raw.name || raw.id || '(Empty)');
        return String(raw);
      };

      const rowSet = new Set<string>();
      const colSet = new Set<string>();
      const cellBuckets = new Map<string, Map<string, any[]>>();
      const rowAllBuckets = new Map<string, any[]>();
      const colAllBuckets = new Map<string, any[]>();
      const allVals: any[] = [];

      for (const r of records) {
        const rk = rowField ? normalizeGroupVal(r[rowField]) : 'All';
        const ck = colField ? normalizeGroupVal(r[colField]) : 'Total';
        rowSet.add(rk);
        colSet.add(ck);
        const val = metric === 'count' ? 1 : r[summaryField];

        if (!cellBuckets.has(rk)) cellBuckets.set(rk, new Map());
        const rMap = cellBuckets.get(rk)!;
        if (!rMap.has(ck)) rMap.set(ck, []);
        rMap.get(ck)!.push(val);

        if (!rowAllBuckets.has(rk)) rowAllBuckets.set(rk, []);
        rowAllBuckets.get(rk)!.push(val);
        if (!colAllBuckets.has(ck)) colAllBuckets.set(ck, []);
        colAllBuckets.get(ck)!.push(val);
        allVals.push(val);
      }

      const rowLabels = Array.from(rowSet);
      const colLabels = Array.from(colSet);
      const matrix: Record<string, Record<string, number>> = {};
      const rowTotals: Record<string, number> = {};
      const colTotals: Record<string, number> = {};

      for (const rk of rowLabels) {
        matrix[rk] = {};
        for (const ck of colLabels) {
          const arr = cellBuckets.get(rk)?.get(ck) || [];
          matrix[rk][ck] = arr.length === 0 ? 0 : this.computeAggregate(arr, metric);
        }
        rowTotals[rk] = this.computeAggregate(rowAllBuckets.get(rk) || [], metric);
      }
      for (const ck of colLabels) {
        colTotals[ck] = this.computeAggregate(colAllBuckets.get(ck) || [], metric);
      }
      const grandTotal = this.computeAggregate(allVals, metric);

      return {
        widgetId: widget.id,
        type: 'pivot',
        totalRecords: records.length,
        pivot: {
          rowField,
          colField,
          metric,
          summaryField,
          rowLabels,
          colLabels,
          matrix,
          rowTotals,
          colTotals,
          grandTotal,
        },
      } as any;
    }

    // 3. Grouped Charts: Bar, Line (with optional secondary Y-axis), Pie, Donut, Funnel
    const xField = cfg.xField;
    const includeEmpty = cfg.includeEmpty !== false;
    const buckets = new Map<string, Record<string, any>[]>();
    for (const r of records) {
      const raw = xField ? r[xField] : 'All';
      const key =
        raw === null || raw === undefined || raw === ''
          ? includeEmpty
            ? '(Empty)'
            : null
          : String(raw);
      if (key === null) continue;
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key)!.push(r);
    }

    const ySeriesConfig: Array<{
      field?: string;
      agg: string;
      label?: string;
      secondaryYAxis?: boolean;
    }> = Array.isArray(cfg.ySeries) && cfg.ySeries.length > 0
      ? cfg.ySeries
      : [
          {
            field: cfg.yField,
            agg: cfg.aggregation || (cfg.yField ? 'sum' : 'count'),
            label: cfg.yField ? `${cfg.aggregation || 'sum'}(${cfg.yField})` : 'Count',
            secondaryYAxis: false,
          },
        ];

    let entries = Array.from(buckets.entries()).map(([cat, rows]) => {
      const primary = ySeriesConfig[0];
      const primaryVal = this.computeAggregate(
        primary.field ? rows.map((r) => r[primary.field!]) : rows,
        primary.agg || 'count',
      );
      return { cat, rows, primaryVal };
    });

    // Sort categories
    const sortBy = cfg.sortBy || 'value'; // 'category' | 'value'
    const sortDir = cfg.sortOrder === 'asc' ? 1 : -1;
    entries.sort((a, b) =>
      sortBy === 'category'
        ? a.cat.localeCompare(b.cat) * sortDir
        : (a.primaryVal - b.primaryVal) * sortDir,
    );

    // Optional Category Limit + Others bucket
    const limit = Number(cfg.categoryLimit || 0);
    if (limit > 0 && entries.length > limit) {
      const head = entries.slice(0, limit);
      if (cfg.includeOthers) {
        const tailRows = entries.slice(limit).flatMap((e) => e.rows);
        head.push({
          cat: 'Others',
          rows: tailRows,
          primaryVal: this.computeAggregate(
            ySeriesConfig[0].field ? tailRows.map((r) => r[ySeriesConfig[0].field!]) : tailRows,
            ySeriesConfig[0].agg || 'count',
          ),
        });
      }
      entries = head;
    }

    const categories = entries.map((e) => e.cat);
    const series = ySeriesConfig.map((s) => ({
      name: s.label || (s.field ? `${s.agg}(${s.field})` : 'Count'),
      yAxisIndex: s.secondaryYAxis ? 1 : 0,
      data: entries.map((e) =>
        this.computeAggregate(s.field ? e.rows.map((r) => r[s.field!]) : e.rows, s.agg || 'count'),
      ),
    }));

    const pieData = entries.map((e) => ({ name: e.cat, value: e.primaryVal }));

    return {
      widgetId: widget.id,
      type: widget.type,
      totalRecords: records.length,
      categories,
      series,
      pieData,
    };
  }
}
