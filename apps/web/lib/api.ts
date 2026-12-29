import type { ApiResponse, PaginatedMeta } from '@reloop/shared';

const API_BASE = '/api/v1';
const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export class ApiRequestError extends Error {
  statusCode: number;
  code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'ApiRequestError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') {
    return null;
  }
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${name}=`));
  if (!match) {
    return null;
  }
  return decodeURIComponent(match.split('=').slice(1).join('='));
}

async function ensureCsrfToken(): Promise<string | null> {
  const existing = readCookie('csrf_token');
  if (existing) {
    return existing;
  }
  try {
    const res = await fetch(`${API_BASE}/auth/csrf`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) {
      return null;
    }
    const json = await res.json();
    return json?.data?.csrfToken ?? readCookie('csrf_token');
  } catch {
    return null;
  }
}

let refreshInFlight: Promise<boolean> | null = null;

async function tryRefreshSession(): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight;
  }

  refreshInFlight = fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    credentials: 'include',
  })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });

  return refreshInFlight;
}

export interface ApiFetchOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  skipAuthRefresh?: boolean;
  skipCsrf?: boolean;
}

function normalizePath(path: string): string {
  if (path.startsWith('http://') || path.startsWith('https://')) {
    return path;
  }
  const withSlash = path.startsWith('/') ? path : `/${path}`;
  return withSlash.startsWith(API_BASE) ? withSlash : `${API_BASE}${withSlash}`;
}

export async function apiFetchRaw<T = unknown>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<ApiResponse<T>> {
  const method = (options.method || 'GET').toUpperCase();
  const headers = new Headers(options.headers);
  const url = normalizePath(path);

  const isFormData =
    typeof FormData !== 'undefined' && options.body instanceof FormData;

  let serializedBody: BodyInit | undefined;
  if (options.body !== undefined) {
    if (isFormData || typeof options.body === 'string') {
      serializedBody = options.body as BodyInit;
    } else {
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      serializedBody = JSON.stringify(options.body);
    }
  }

  if (MUTATING_METHODS.has(method) && !options.skipCsrf && typeof window !== 'undefined') {
    const csrf = await ensureCsrfToken();
    if (csrf) {
      headers.set('X-CSRF-Token', csrf);
    }
  }

  const doRequest = () =>
    fetch(url, {
      ...options,
      method,
      headers,
      body: serializedBody,
      credentials: 'include',
    });

  let response = await doRequest();

  const isAuthEndpoint =
    url.includes('/auth/login') ||
    url.includes('/auth/register') ||
    url.includes('/auth/refresh');

  if (
    response.status === 401 &&
    !options.skipAuthRefresh &&
    !isAuthEndpoint &&
    typeof window !== 'undefined'
  ) {
    const refreshed = await tryRefreshSession();
    if (refreshed) {
      if (MUTATING_METHODS.has(method) && !options.skipCsrf) {
        const nextCsrf = readCookie('csrf_token');
        if (nextCsrf) {
          headers.set('X-CSRF-Token', nextCsrf);
        }
      }
      response = await doRequest();
    }
  }

  const text = await response.text();
  let json: Record<string, unknown> | null = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  if (!response.ok) {
    const code =
      typeof json?.code === 'string' ? json.code : `HTTP_${response.status}`;
    const message =
      typeof json?.message === 'string'
        ? json.message
        : response.statusText || 'Yêu cầu thất bại';
    throw new ApiRequestError(response.status, code, message);
  }

  if (json && typeof json === 'object' && 'data' in json) {
    return json as unknown as { data: T; meta?: PaginatedMeta };
  }

  return { data: (json as unknown) as T };
}

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {},
): Promise<T> {
  const res = await apiFetchRaw<T>(path, options);
  return res.data;
}

export const api = {
  get: <T = unknown>(path: string, options?: ApiFetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'GET' }),
  post: <T = unknown>(path: string, body?: unknown, options?: ApiFetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'POST', body }),
  patch: <T = unknown>(path: string, body?: unknown, options?: ApiFetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'PATCH', body }),
  put: <T = unknown>(path: string, body?: unknown, options?: ApiFetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'PUT', body }),
  delete: <T = unknown>(path: string, options?: ApiFetchOptions) =>
    apiFetch<T>(path, { ...options, method: 'DELETE' }),
};

