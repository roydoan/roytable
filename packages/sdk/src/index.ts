import type {
  ApiTokenDto,
  BaseDto,
  HealthResponse,
  RpcBatchOp,
  RpcBatchResultItem,
  SidebarSectionDto,
  UserProfile,
  WorkspaceDto,
} from '@nc/shared';

export interface NcSdkOptions {
  baseUrl: string;
  token?: string;
  apiToken?: string;
}

export class NcSdkClient {
  private baseUrl: string;
  private token?: string;
  private apiToken?: string;

  constructor(options: NcSdkOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.token = options.token;
    this.apiToken = options.apiToken;
  }

  setToken(token?: string): void {
    this.token = token;
  }

  private headers(): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.token) h['Authorization'] = `Bearer ${this.token}`;
    if (this.apiToken) h['xc-token'] = this.apiToken;
    return h;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: { ...this.headers(), ...(init?.headers as Record<string, string>) },
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`HTTP ${res.status}: ${text}`);
    }
    return (await res.json()) as T;
  }

  health(): Promise<HealthResponse> {
    return this.request<HealthResponse>('/api/v1/health');
  }

  me(): Promise<UserProfile> {
    return this.request<UserProfile>('/api/v1/auth/user/me');
  }

  listWorkspaces(): Promise<WorkspaceDto[]> {
    return this.request<WorkspaceDto[]>('/api/v1/workspaces');
  }

  listBases(workspaceId: string): Promise<BaseDto[]> {
    return this.request<BaseDto[]>(`/api/v1/workspaces/${workspaceId}/bases`);
  }

  listSections(baseId: string): Promise<SidebarSectionDto[]> {
    return this.request<SidebarSectionDto[]>(`/api/v1/bases/${baseId}/sections`);
  }

  listApiTokens(workspaceId: string, baseId?: string): Promise<ApiTokenDto[]> {
    const qs = baseId ? `?baseId=${encodeURIComponent(baseId)}` : '';
    return this.request<ApiTokenDto[]>(`/api/v1/workspaces/${workspaceId}/tokens${qs}`);
  }

  rpc<T = any>(
    workspaceId: string,
    baseId: string,
    operation: string,
    body?: Record<string, any>,
  ): Promise<T> {
    return this.request<T>(
      `/api/v2/internal/${workspaceId}/${baseId}?operation=${encodeURIComponent(operation)}`,
      {
        method: body ? 'POST' : 'GET',
        body: body ? JSON.stringify(body) : undefined,
      },
    );
  }

  rpcBatch(
    workspaceId: string,
    baseId: string,
    ops: RpcBatchOp[],
  ): Promise<{ results: RpcBatchResultItem[] }> {
    return this.request<{ results: RpcBatchResultItem[] }>(
      `/api/v2/internal/${workspaceId}/${baseId}?operation=batch`,
      {
        method: 'POST',
        body: JSON.stringify({ ops }),
      },
    );
  }
}
