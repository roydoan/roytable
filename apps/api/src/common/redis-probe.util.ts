import * as net from 'node:net';

export interface RedisConnConfig {
  host: string;
  port: number;
  password?: string;
}

export function probeTcpPort(host: string, port: number, timeoutMs = 300): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

/**
 * Returns a Redis connection config ONLY when Redis is enabled AND reachable
 * within 300ms. Returns null in Zero-Docker / local-first mode so BullMQ never
 * spams ECONNREFUSED retry errors.
 */
export async function resolveOptionalRedis(): Promise<RedisConnConfig | null> {
  if ((process.env.REDIS_ENABLED || '').toLowerCase() === 'false') {
    return null;
  }

  let host = (process.env.REDIS_HOST || '').trim();
  let port = Number(process.env.REDIS_PORT || 6379);
  let password = process.env.REDIS_PASSWORD || undefined;

  const urlRaw = (process.env.REDIS_URL || '').trim();
  if (urlRaw) {
    try {
      const u = new URL(urlRaw);
      host = u.hostname || host || '127.0.0.1';
      port = u.port ? Number(u.port) : 6379;
      if (u.password) password = decodeURIComponent(u.password);
    } catch {
      // ignore malformed URL
    }
  }

  if (!host) return null;

  const reachable = await probeTcpPort(host, port, 300);
  if (!reachable) return null;

  return { host, port, ...(password ? { password } : {}) };
}
