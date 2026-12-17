/** Normalize API base URL (no trailing slash). */
export function normalizeApiBase(base: string): string {
  return base.trim().replace(/\/$/, '');
}

export function isLocalApiHost(apiBase: string): boolean {
  try {
    const host = new URL(normalizeApiBase(apiBase)).hostname;
    return host === 'localhost' || host === '127.0.0.1';
  } catch {
    return false;
  }
}

/** Chrome host_permissions entry for fetch/script to the qualification API. */
export function apiHostPermission(apiBase: string): string {
  return `${new URL(normalizeApiBase(apiBase)).origin}/*`;
}

/** Resolve API base at runtime (Vite-injected). */
export function resolveApiBase(): string {
  const fromEnv = import.meta.env.VITE_API_BASE;
  if (typeof fromEnv === 'string' && fromEnv.trim()) {
    const base = normalizeApiBase(fromEnv);
    if (!import.meta.env.DEV && isLocalApiHost(base)) {
      return '';
    }
    return base;
  }
  if (import.meta.env.DEV) {
    return 'http://localhost:8787';
  }
  return '';
}
