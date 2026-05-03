import type { TokenPair } from '../shared/dto/auth';
import { clearSession, getAccessToken, getRefreshToken, setSession } from '../store/session';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/v1';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | undefined,
    message: string,
    public readonly detail?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  accessToken?: string;
  /** Set true for endpoints that must not send auth (otp/request, otp/verify, refresh). */
  anonymous?: boolean;
  /** Internal: prevents infinite refresh loops. */
  _retried?: boolean;
};

type ErrorEnvelope = {
  code?: string;
  status?: number;
  title?: string;
  detail?: string;
};

let pendingRefresh: Promise<TokenPair | null> | null = null;

async function refreshOnce(): Promise<TokenPair | null> {
  if (pendingRefresh) return pendingRefresh;
  const refreshToken = getRefreshToken();
  if (!refreshToken) return null;
  pendingRefresh = (async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return null;
      const pair = (await res.json()) as TokenPair;
      await setSession(pair);
      return pair;
    } catch {
      return null;
    } finally {
      pendingRefresh = null;
    }
  })();
  return pendingRefresh;
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, accessToken, anonymous = false, _retried = false } = options;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  const token = accessToken ?? (anonymous ? null : getAccessToken());
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!anonymous && response.status === 401 && !_retried) {
    const refreshed = await refreshOnce();
    if (refreshed) {
      return apiRequest<T>(path, { ...options, _retried: true });
    }
    await clearSession();
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as unknown) : null;

  if (!response.ok) {
    const env = (payload as ErrorEnvelope | null) ?? {};
    throw new ApiError(
      response.status,
      env.code,
      env.title ?? `Request failed (${response.status})`,
      env.detail,
    );
  }

  return payload as T;
}
