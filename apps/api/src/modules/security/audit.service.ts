import { Injectable } from '@nestjs/common';
import { generateShortId, type AuditCategory } from '@nc/shared';
import { DatabaseService } from '../../database/database.service';

export interface LogAuditInput {
  workspaceId?: string | null;
  baseId?: string | null;
  actorId?: string | null;
  actorEmail?: string | null;
  category: AuditCategory;
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, any>;
  ipAddress?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly db: DatabaseService) {}

  async log(input: LogAuditInput): Promise<void> {
    try {
      let actorEmail = input.actorEmail ?? null;
      if (!actorEmail && input.actorId) {
        const u = await this.db
          .meta('users')
          .select('email')
          .where({ id: input.actorId })
          .first();
        actorEmail = u?.email ?? null;
      }

      let workspaceId = input.workspaceId ?? null;
      if (!workspaceId && input.baseId) {
        const b = await this.db
          .meta('bases')
          .select('workspace_id')
          .where({ id: input.baseId })
          .first();
        workspaceId = b?.workspace_id ?? null;
      }

      await this.db.meta('audit_logs').insert({
        id: generateShortId('aud'),
        workspace_id: workspaceId,
        base_id: input.baseId ?? null,
        actor_id: input.actorId ?? null,
        actor_email: actorEmail,
        category: input.category,
        action: input.action,
        resource_type: input.resourceType ?? null,
        resource_id: input.resourceId ?? null,
        metadata_json: input.metadata || {},
        ip_address: input.ipAddress ?? null,
      });
    } catch {
      // Audit logging should never crash core requests if table isn't migrated yet
    }
  }

  async query(params: {
    workspaceId?: string;
    baseId?: string;
    category?: string;
    action?: string;
    actorId?: string;
    search?: string;
    from?: string;
    to?: string;
    limit?: number;
    offset?: number;
  }) {
    const limit = Math.min(Math.max(Number(params.limit || 50), 1), 200);
    const offset = Math.max(Number(params.offset || 0), 0);

    const buildQuery = () => {
      const q = this.db.meta('audit_logs');
      if (params.workspaceId) q.where({ workspace_id: params.workspaceId });
      if (params.baseId) q.andWhere({ base_id: params.baseId });
      if (params.category) q.andWhere({ category: params.category });
      if (params.action) q.andWhere('action', 'ilike', `%${params.action}%`);
      if (params.actorId) q.andWhere({ actor_id: params.actorId });
      if (params.from) q.andWhere('created_at', '>=', new Date(params.from));
      if (params.to) q.andWhere('created_at', '<=', new Date(params.to));
      if (params.search && params.search.trim()) {
        const like = `%${params.search.trim()}%`;
        q.andWhere((qb) => {
          qb.where('action', 'ilike', like)
            .orWhere('actor_email', 'ilike', like)
            .orWhere('resource_type', 'ilike', like)
            .orWhere('resource_id', 'ilike', like)
            .orWhereRaw('metadata_json::text ILIKE ?', [like]);
        });
      }
      return q;
    };

    const [countRow, list] = await Promise.all([
      buildQuery().count<{ count: string }>('* as count').first(),
      buildQuery().orderBy('created_at', 'desc').limit(limit).offset(offset),
    ]);

    return {
      list,
      pageInfo: {
        totalRows: Number(countRow?.count || 0),
        limit,
        offset,
      },
    };
  }
}
