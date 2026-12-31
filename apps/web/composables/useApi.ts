import type { RpcBatchOp, RpcBatchResultItem } from '@nc/shared';

export function useApi() {
  const config = useRuntimeConfig();
  const apiBase = (config.public.apiBase as string) || 'http://localhost:8080';

  function getToken(): string | null {
    if (import.meta.client) {
      return localStorage.getItem('nc_jwt_token');
    }
    return null;
  }

  async function request<T>(path: string, options: Record<string, any> = {}): Promise<T> {
    const token = getToken();
    const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
    const headers: Record<string, string> = {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(options.headers || {}),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    return await $fetch<T>(`${apiBase}${path}`, {
      ...options,
      headers,
    });
  }

  function rpc<T = any>(
    wid: string,
    bid: string,
    operation: string,
    body?: Record<string, any>,
    params?: Record<string, any>,
  ): Promise<T> {
    const qs = new URLSearchParams({ operation });
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null) qs.set(k, String(v));
      }
    }
    return request<T>(`/api/v2/internal/${wid}/${bid}?${qs.toString()}`, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  function rpcBatch(
    wid: string,
    bid: string,
    ops: RpcBatchOp[],
  ): Promise<{ results: RpcBatchResultItem[] }> {
    return request<{ results: RpcBatchResultItem[] }>(
      `/api/v2/internal/${wid}/${bid}?operation=batch`,
      {
        method: 'POST',
        body: JSON.stringify({ ops }),
      },
    );
  }

  function get<T = any>(path: string, options: Record<string, any> = {}): Promise<T> {
    return request<T>(path, { ...options, method: 'GET' });
  }

  function post<T = any>(path: string, body?: any, options: Record<string, any> = {}): Promise<T> {
    return request<T>(path, {
      ...options,
      method: 'POST',
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    });
  }

  function patch<T = any>(path: string, body?: any, options: Record<string, any> = {}): Promise<T> {
    return request<T>(path, {
      ...options,
      method: 'PATCH',
      body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    });
  }

  function del<T = any>(path: string, options: Record<string, any> = {}): Promise<T> {
    return request<T>(path, { ...options, method: 'DELETE' });
  }

  return {
    apiBase,
    request,
    get,
    post,
    patch,
    del,
    rpc,
    rpcBatch,
  };
}
