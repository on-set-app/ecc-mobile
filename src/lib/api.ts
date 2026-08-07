import Constants from 'expo-constants';

import type { TokenPair } from '../shared/dto/auth';
import { clearSession, getAccessToken, getRefreshToken, setSession } from '../store/session';

const API_PORT = 3000;
const API_PATH_PREFIX = '/v1';

/**
 * Dev resilience: this machine hops networks constantly (home wifi ↔
 * hotspot), which used to strand the baked-in EXPO_PUBLIC_API_URL on a
 * dead IP after every hop. In dev we instead derive the API host from
 * wherever Metro served the bundle (Constants.expoConfig.hostUri — the
 * phone reached THAT address to load the app, so the backend on the same
 * machine is reachable there too). Production builds always use the env.
 */
function resolveApiBaseUrl(): string {
  if (__DEV__) {
    const hostUri = Constants.expoConfig?.hostUri;
    const host = hostUri?.split(':')[0];
    if (host) return `http://${host}:${API_PORT}${API_PATH_PREFIX}`;
  }
  return process.env.EXPO_PUBLIC_API_URL ?? `http://localhost:${API_PORT}${API_PATH_PREFIX}`;
}

const API_BASE_URL = resolveApiBaseUrl();

// =============================================================================
// Dev media-URL normalization
// -----------------------------------------------------------------------------
// The dev media stub (backend R2_PUBLIC_BASE_URL) mints absolute URLs like
// http://localhost:3000/v1/media/dev/… — and those exact strings get stored
// in MediaAsset rows and returned in every presign/profile payload. From a
// phone, "localhost" (or any previous LAN IP after a network hop) is
// unreachable, breaking both uploads (presigned PUT) and image rendering.
// In dev we rewrite the origin of any such URL in API responses to the API
// origin we actually reached. Production R2 URLs never match the marker.
// =============================================================================

const DEV_MEDIA_PATH_MARKER = '/v1/media/dev/';
const DEV_MEDIA_ORIGIN_PATTERN = /^https?:\/\/[^/]+/;

function rewriteDevMediaUrls(value: unknown): unknown {
  if (typeof value === 'string') {
    if (!value.includes(DEV_MEDIA_PATH_MARKER)) return value;
    const apiOrigin = API_BASE_URL.replace(/\/v1\/?$/, '');
    return value.replace(DEV_MEDIA_ORIGIN_PATTERN, apiOrigin);
  }
  if (Array.isArray(value)) return value.map(rewriteDevMediaUrls);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      out[key] = rewriteDevMediaUrls(entry);
    }
    return out;
  }
  return value;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string | undefined,
    message: string,
    public readonly detail?: string,
    /**
     * Structured detail the server attached to the failure — e.g. the
     * bookings blocking a project close. The server has always sent this;
     * the client threw it away until Phase 9 needed to name what was in the
     * way instead of saying "something is". Untyped here on purpose: each
     * call site narrows the shape it knows how to render.
     */
    public readonly params?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

type RequestOptions = {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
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
  params?: Record<string, unknown>;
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
      env.params,
    );
  }

  return (__DEV__ ? rewriteDevMediaUrls(payload) : payload) as T;
}
