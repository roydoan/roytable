import { Injectable } from '@nestjs/common';
import type { McpToolDefinition } from '@nc/shared';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator';
import { WorkflowsService } from '../automation/workflows.service';
import { BasesService } from '../bases/bases.service';
import { FieldsService } from '../fields/fields.service';
import { RecordsService } from '../records/records.service';
import { DocsService } from '../studio/docs.service';
import { TablesService } from '../tables/tables.service';
import { ViewsService } from '../views/views.service';
import { WorkspacesService } from '../workspaces/workspaces.service';

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, any>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: any;
  error?: { code: number; message: string; data?: any };
}

@Injectable()
export class McpService {
  constructor(
    private readonly workspaces: WorkspacesService,
    private readonly bases: BasesService,
    private readonly tables: TablesService,
    private readonly fields: FieldsService,
    private readonly records: RecordsService,
    private readonly views: ViewsService,
    private readonly docs: DocsService,
    private readonly workflows: WorkflowsService,
  ) {}

  getServerInfo() {
    return {
      name: 'roytable-mcp',
      version: '1.0.0',
      protocolVersion: '2025-03-26',
      transport: 'streamable-http',
      endpoint: '/mcp',
      capabilities: {
        tools: { listChanged: false },
      },
      toolCount: this.listTools().length,
    };
  }

  listTools(): McpToolDefinition[] {
    return [
      // Workspace Tools
      {
        name: 'list_workspaces',
        description: 'List all workspaces accessible to the authenticated user/token',
        inputSchema: { type: 'object', properties: {} },
      },
      {
        name: 'list_bases',
        description: 'List all projects/bases inside a workspace (honors Private Project ACL)',
        inputSchema: {
          type: 'object',
          properties: { workspaceId: { type: 'string' } },
          required: ['workspaceId'],
        },
      },
      // Schema Tools
      {
        name: 'list_tables',
        description: 'List all tables and fields in a base (honors Table & Field ACL)',
        inputSchema: {
          type: 'object',
          properties: { baseId: { type: 'string' } },
          required: ['baseId'],
        },
      },
      {
        name: 'get_table_schema',
        description: 'Get detailed fields, views, and relations for a table',
        inputSchema: {
          type: 'object',
          properties: { tableId: { type: 'string' } },
          required: ['tableId'],
        },
      },
      {
        name: 'create_table',
        description: 'Create a new table inside a base',
        inputSchema: {
          type: 'object',
          properties: {
            baseId: { type: 'string' },
            title: { type: 'string' },
          },
          required: ['baseId', 'title'],
        },
      },
      {
        name: 'create_field',
        description: 'Create a new column/field on a table',
        inputSchema: {
          type: 'object',
          properties: {
            tableId: { type: 'string' },
            title: { type: 'string' },
            uidt: { type: 'string' },
            options_json: { type: 'object' },
          },
          required: ['tableId', 'title', 'uidt'],
        },
      },
      // Record Tools (Full ACL + RLS + Scoped API Token enforcement!)
      {
        name: 'list_records',
        description: 'Query records from a table with search, sort, and pagination (RLS & Field ACL enforced)',
        inputSchema: {
          type: 'object',
          properties: {
            baseId: { type: 'string' },
            tableId: { type: 'string' },
            search: { type: 'string' },
            limit: { type: 'number' },
            offset: { type: 'number' },
          },
          required: ['baseId', 'tableId'],
        },
      },
      {
        name: 'get_record',
        description: 'Get a single record by ID (RLS & Field ACL enforced)',
        inputSchema: {
          type: 'object',
          properties: {
            baseId: { type: 'string' },
            tableId: { type: 'string' },
            rowId: { type: 'string' },
          },
          required: ['baseId', 'tableId', 'rowId'],
        },
      },
      {
        name: 'create_record',
        description: 'Insert a new record into a table (honors create ACL & token scope)',
        inputSchema: {
          type: 'object',
          properties: {
            baseId: { type: 'string' },
            tableId: { type: 'string' },
            data: { type: 'object' },
          },
          required: ['baseId', 'tableId', 'data'],
        },
      },
      {
        name: 'update_record',
        description: 'Update an existing record by ID (honors update ACL, RLS & token scope)',
        inputSchema: {
          type: 'object',
          properties: {
            baseId: { type: 'string' },
            tableId: { type: 'string' },
            rowId: { type: 'string' },
            data: { type: 'object' },
          },
          required: ['baseId', 'tableId', 'rowId', 'data'],
        },
      },
      {
        name: 'delete_record',
        description: 'Soft-delete a record by ID (honors delete ACL, RLS & token scope)',
        inputSchema: {
          type: 'object',
          properties: {
            baseId: { type: 'string' },
            tableId: { type: 'string' },
            rowId: { type: 'string' },
          },
          required: ['baseId', 'tableId', 'rowId'],
        },
      },
      // View Tools
      {
        name: 'list_views',
        description: 'List all visible views on a table',
        inputSchema: {
          type: 'object',
          properties: { tableId: { type: 'string' } },
          required: ['tableId'],
        },
      },
      {
        name: 'create_view',
        description: 'Create a new view on a table (grid, kanban, gallery, calendar, map, timeline, gantt, list, form)',
        inputSchema: {
          type: 'object',
          properties: {
            tableId: { type: 'string' },
            title: { type: 'string' },
            type: { type: 'string' },
          },
          required: ['tableId', 'title', 'type'],
        },
      },
      // Doc Tools
      {
        name: 'list_docs',
        description: 'List all Documents in a base',
        inputSchema: {
          type: 'object',
          properties: { baseId: { type: 'string' } },
          required: ['baseId'],
        },
      },
      {
        name: 'get_doc',
        description: 'Read a Document by ID',
        inputSchema: {
          type: 'object',
          properties: { docId: { type: 'string' } },
          required: ['docId'],
        },
      },
      {
        name: 'create_doc',
        description: 'Create a new Document in a base',
        inputSchema: {
          type: 'object',
          properties: {
            baseId: { type: 'string' },
            title: { type: 'string' },
            content_json: { type: 'object' },
          },
          required: ['baseId', 'title'],
        },
      },
      // Workflow Tools
      {
        name: 'list_workflows',
        description: 'List all visual workflows in a base',
        inputSchema: {
          type: 'object',
          properties: { baseId: { type: 'string' } },
          required: ['baseId'],
        },
      },
      {
        name: 'run_workflow',
        description: 'Execute a workflow by ID with an optional input payload and return step logs',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            payload: { type: 'object' },
          },
          required: ['workflowId'],
        },
      },
    ];
  }

  async handleJsonRpc(
    req: JsonRpcRequest,
    user: AuthenticatedUser,
  ): Promise<JsonRpcResponse> {
    const id = req.id ?? null;

    try {
      switch (req.method) {
        case 'initialize':
          return {
            jsonrpc: '2.0',
            id,
            result: {
              protocolVersion: '2025-03-26',
              capabilities: { tools: { listChanged: false } },
              serverInfo: { name: 'roytable-mcp', version: '1.0.0' },
            },
          };

        case 'notifications/initialized':
        case 'ping':
          return { jsonrpc: '2.0', id, result: {} };

        case 'tools/list':
          return {
            jsonrpc: '2.0',
            id,
            result: { tools: this.listTools() },
          };

        case 'tools/call': {
          const toolName = String(req.params?.name || '');
          const args = (req.params?.arguments || {}) as Record<string, any>;
          try {
            const out = await this.invokeTool(toolName, args, user);
            return {
              jsonrpc: '2.0',
              id,
              result: {
                content: [{ type: 'text', text: JSON.stringify(out) }],
                structuredContent: out,
                isError: false,
              },
            };
          } catch (err: any) {
            const status = err?.status || err?.getStatus?.() || 500;
            return {
              jsonrpc: '2.0',
              id,
              result: {
                content: [{ type: 'text', text: err?.message || 'Tool execution error' }],
                isError: true,
                errorStatus: status,
              },
            };
          }
        }

        default:
          return {
            jsonrpc: '2.0',
            id,
            error: { code: -32601, message: `Method not found: ${req.method}` },
          };
      }
    } catch (err: any) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32000, message: err?.message || 'Internal MCP server error' },
      };
    }
  }

  private async invokeTool(
    name: string,
    args: Record<string, any>,
    user: AuthenticatedUser,
  ): Promise<any> {
    switch (name) {
      case 'list_workspaces':
        return this.workspaces.listForUser(user.id);
      case 'list_bases':
        return this.bases.listByWorkspace(args.workspaceId, user);
      case 'list_tables':
        return this.tables.listByBase(args.baseId, user);
      case 'get_table_schema':
        return this.tables.getById(args.tableId, user);
      case 'create_table':
        return this.tables.create(args.baseId, user, { title: args.title });
      case 'create_field':
        return this.fields.create(args.tableId, user.id, {
          title: args.title,
          uidt: (args.uidt || 'SingleLineText') as any,
          options_json: args.options_json,
        });
      case 'list_records':
        return this.records.list(args.baseId, args.tableId, user, {
          search: args.search,
          limit: args.limit ?? 100,
          offset: args.offset ?? 0,
        });
      case 'get_record':
        return this.records.getOne(args.baseId, args.tableId, args.rowId, user);
      case 'create_record':
        return this.records.create(args.baseId, args.tableId, user, args.data || {});
      case 'update_record':
        return this.records.update(args.baseId, args.tableId, args.rowId, user, args.data || {});
      case 'delete_record':
        return this.records.softDelete(args.baseId, args.tableId, args.rowId, user);
      case 'list_views':
        return this.views.listByTable(args.tableId, user.id);
      case 'create_view':
        return this.views.createView(args.tableId, user.id, {
          title: args.title,
          type: (args.type || 'grid') as any,
        });
      case 'list_docs':
        return this.docs.listByBase(args.baseId, user);
      case 'get_doc':
        return this.docs.getById(args.docId, user);
      case 'create_doc':
        return this.docs.create(args.baseId, user, {
          title: args.title,
          content_json: args.content_json,
        });
      case 'list_workflows':
        return this.workflows.listByBase(args.baseId, user);
      case 'run_workflow':
        return this.workflows.triggerWorkflowSync(
          args.workflowId,
          user,
          args.payload || {},
          'manual',
          true,
        );
      default:
        throw new Error(`Unknown MCP tool: ${name}`);
    }
  }
}
