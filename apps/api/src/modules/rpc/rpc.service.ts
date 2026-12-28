import { BadRequestException, Injectable } from '@nestjs/common';
import type { RpcBatchOp, RpcBatchResultItem } from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { ApiTokensService } from '../api-tokens/api-tokens.service';
import { BasesService } from '../bases/bases.service';
import { EnterpriseService } from '../enterprise/enterprise.service';
import { FieldsService } from '../fields/fields.service';
import { RelationsService } from '../relations/relations.service';
import { TablesService } from '../tables/tables.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

export interface RpcDispatchContext {
  workspaceId: string;
  baseId: string;
  user: AuthenticatedUser;
  params: Record<string, any>;
  body: Record<string, any>;
}

@Injectable()
export class RpcService {
  constructor(
    private readonly workspacesService: WorkspacesService,
    private readonly basesService: BasesService,
    private readonly enterpriseService: EnterpriseService,
    private readonly apiTokensService: ApiTokensService,
    private readonly tablesService: TablesService,
    private readonly fieldsService: FieldsService,
    private readonly relationsService: RelationsService,
  ) {}

  async execute(operation: string, ctx: RpcDispatchContext): Promise<any> {
    if (!operation) {
      throw new BadRequestException('Missing required query parameter: operation');
    }

    switch (operation) {
      case 'ping':
        return {
          pong: true,
          workspaceId: ctx.workspaceId,
          baseId: ctx.baseId,
          timestamp: new Date().toISOString(),
        };

      case 'workspaceList':
        return this.workspacesService.listForUser(ctx.user.id);

      case 'baseListAll':
        if (ctx.workspaceId && ctx.workspaceId !== 'nc') {
          return this.basesService.listByWorkspace(ctx.workspaceId, ctx.user);
        }
        return this.basesService.listAllForUser(ctx.user);

      case 'baseSchema': {
        const [base, sections, tables, relations] = await Promise.all([
          this.basesService.getById(ctx.baseId, ctx.user),
          this.basesService.listSections(ctx.baseId, ctx.user.id),
          this.tablesService.listByBase(ctx.baseId, ctx.user),
          this.relationsService.listByBase(ctx.baseId, ctx.user.id),
        ]);
        const views = tables.flatMap((t: any) => t.views || []);
        return {
          base,
          sections,
          tables,
          views,
          relations,
        };
      }

      case 'tableGet': {
        const tableId = ctx.params?.tableId || ctx.body?.tableId;
        if (!tableId) throw new BadRequestException('tableId is required');
        return this.tablesService.getById(tableId, ctx.user);
      }

      case 'tableCreate':
        return this.tablesService.create(ctx.baseId, ctx.user, {
          title: ctx.body?.title || 'New Table',
          description: ctx.body?.description,
          parent_folder_id: ctx.body?.parent_folder_id ?? null,
          columns: ctx.body?.columns,
        });

      case 'columnsBulk': {
        const tableId = ctx.params?.tableId || ctx.body?.tableId;
        if (!tableId) throw new BadRequestException('tableId is required');
        return this.fieldsService.bulkUpdate(tableId, ctx.user.id, {
          fields: ctx.body?.fields || [],
          viewId: ctx.body?.viewId,
        });
      }

      case 'erdGraph':
        return this.relationsService.getErdGraph(ctx.baseId, ctx.user.id);

      case 'baseSectionList':
        return this.basesService.listSections(ctx.baseId, ctx.user.id);

      case 'baseSectionCreate':
        return this.basesService.createSection(ctx.baseId, ctx.user.id, {
          title: ctx.body?.title || ctx.params?.title || 'New Folder',
          entity_type: ctx.body?.entity_type || ctx.params?.entity_type || 'folder',
          parent_folder_id: ctx.body?.parent_folder_id ?? null,
          entity_id: ctx.body?.entity_id ?? null,
          order_index: ctx.body?.order_index,
        });

      case 'baseSectionUpdate': {
        const sectionId = ctx.body?.id || ctx.params?.sectionId;
        if (!sectionId) throw new BadRequestException('sectionId is required');
        return this.basesService.updateSection(ctx.baseId, sectionId, ctx.user.id, {
          title: ctx.body?.title,
          parent_folder_id: ctx.body?.parent_folder_id,
          order_index: ctx.body?.order_index,
        });
      }

      case 'baseSectionDelete': {
        const sectionId = ctx.body?.id || ctx.params?.sectionId;
        if (!sectionId) throw new BadRequestException('sectionId is required');
        return this.basesService.deleteSection(ctx.baseId, sectionId, ctx.user.id);
      }

      case 'apiTokenListWithScopes': {
        const targetBaseId = (ctx.params?.baseId as string | undefined) || undefined;
        if (ctx.workspaceId && ctx.workspaceId !== 'nc') {
          return this.apiTokensService.list(ctx.workspaceId, ctx.user.id, targetBaseId);
        }
        return this.apiTokensService.listForUser(ctx.user.id, targetBaseId);
      }

      case 'baseEnvironmentList': {
        const base = await this.basesService.getById(ctx.baseId, ctx.user.id);
        return Object.entries(base.variables_json || {}).map(([key, value]) => ({
          key,
          value,
        }));
      }

      case 'baseTrashList':
        return this.enterpriseService.listTrash(ctx.baseId, ctx.user);

      case 'baseTrashRestore': {
        const itemId = ctx.body?.itemId || ctx.params?.itemId;
        if (!itemId) throw new BadRequestException('itemId is required');
        return this.enterpriseService.restoreTrashItem(ctx.baseId, itemId, ctx.user);
      }

      case 'snapshotList':
        return this.enterpriseService.listSnapshots(ctx.baseId, ctx.user);

      case 'snapshotCreate':
        return this.enterpriseService.createSnapshot(ctx.baseId, ctx.user, ctx.body || {});

      case 'snapshotRestore': {
        const snapshotId = ctx.body?.snapshotId || ctx.params?.snapshotId;
        if (!snapshotId) throw new BadRequestException('snapshotId is required');
        return this.enterpriseService.restoreSnapshot(ctx.baseId, snapshotId, ctx.user);
      }

      case 'undoRedoPeek':
        await this.basesService.getById(ctx.baseId, ctx.user.id);
        return { canUndo: false, canRedo: false };

      case 'workspaceAppList':
        if (ctx.workspaceId && ctx.workspaceId !== 'nc') {
          await this.workspacesService.assertMembership(ctx.workspaceId, ctx.user.id);
        }
        return { list: [] };

      case 'documentListAll':
        await this.basesService.getById(ctx.baseId, ctx.user.id);
        return { list: [] };

      default:
        throw new BadRequestException(`Unsupported RPC operation: ${operation}`);
    }
  }

  async executeBatch(
    ops: RpcBatchOp[],
    baseCtx: Omit<RpcDispatchContext, 'params' | 'body'>,
  ): Promise<{ results: RpcBatchResultItem[] }> {
    if (!Array.isArray(ops)) {
      throw new BadRequestException('Batch payload must include an "ops" array');
    }

    const results = await Promise.all(
      ops.map(async (op): Promise<RpcBatchResultItem> => {
        try {
          const data = await this.execute(op.operation, {
            ...baseCtx,
            params: op.params || {},
            body: op.body || {},
          });
          return { operation: op.operation, ok: true, data };
        } catch (err: any) {
          return {
            operation: op.operation,
            ok: false,
            error: err?.message || 'RPC operation failed',
          };
        }
      }),
    );

    return { results };
  }
}
