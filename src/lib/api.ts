import Constants from 'expo-constants';

import type { TokenPair } from '../shared/dto/auth';
import { clearSession, getAccessToken, getRefreshToken, setRefreshedSession } from '../store/session';

import { reportRefusal } from './account-type-required';
import { resolveApiBaseUrl } from './api-base-url';
import { conditionalGet, type ConditionalGetResult } from './conditional-get';

// Dev: the Metro host. Release: EXPO_PUBLIC_API_URL, else production.
const API_BASE_URL = resolveApiBaseUrl({
  isDev: __DEV__,
  hostUri: Constants.expoConfig?.hostUri,
  envUrl: process.env.EXPO_PUBLIC_API_URL,
});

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
  /** Set true for endpoints that must not send auth (sign-up, sign-in, password reset, refresh). */
  anonymous?: boolean;
  /** Extra request headers (e.g. the referral reads' X-Device-Id). */
  headers?: Record<string, string>;
  /**
   * Opt-in for the contract B8 calls, which tell a server without their
   * route by its status: a failure whose body is not JSON (a gateway's or
   * proxy's HTML 404 / 405 page) becomes an ApiError with that status.
   * Every other caller keeps the parse error such a body has always thrown.
   */
  nonJsonErrorAsApiError?: boolean;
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

/** A refresh's answer: the new pair, or the refresh token that was refused. */
type RefreshResult = { kind: 'refreshed' } | { kind: 'refused'; refreshToken: string } | { kind: 'none' };

let pendingRefresh: Promise<RefreshResult> | null = null;

/** The answers that mean the refresh token itself was refused. */
const REFRESH_REFUSED_STATUSES = new Set([400, 401, 403]);

/**
 * One POST /auth/refresh at a time. The new pair is kept only while the
 * session still holds the refresh token it was made with (a sign-out or a
 * newer session meanwhile wins).
 */
async function refreshOnce(): Promise<RefreshResult> {
  if (pendingRefresh) return pendingRefresh;
  const refreshToken = getRefreshToken();
  if (!refreshToken) return { kind: 'none' };
  pendingRefresh = (async (): Promise<RefreshResult> => {
    try {
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      // Only a refusal of the token itself ends the session; a busy server,
      // a 5xx or the 429 limit says nothing about the token.
      if (REFRESH_REFUSED_STATUSES.has(res.status)) return { kind: 'refused', refreshToken };
      if (!res.ok) return { kind: 'none' };
      const pair = (await res.json()) as TokenPair;
      return (await setRefreshedSession(pair, refreshToken)) ? { kind: 'refreshed' } : { kind: 'none' };
    } catch {
      return { kind: 'none' };
    } finally {
      pendingRefresh = null;
    }
  })();
  return pendingRefresh;
}

/**
 * Swap the stored refresh token for a new pair now, through the same single
 * refresh every 401 uses, so one refresh token is never sent twice at once.
 * True when the session holds the new pair.
 */
export async function refreshSessionNow(): Promise<boolean> {
  return (await refreshOnce()).kind === 'refreshed';
}

/**
 * After a 401 with `usedToken`: retry when the session already holds a newer
 * access token (another call refreshed, or a new sign-in), else refresh.
 * The session is cleared only when the refresh token the server refused is
 * still the stored one.
 */
async function recoverFrom401(usedToken: string | null): Promise<'retry' | 'fail'> {
  const current = getAccessToken();
  if (current && current !== usedToken) return 'retry';
  const result = await refreshOnce();
  if (result.kind === 'refreshed') return 'retry';
  if (result.kind === 'refused' && getRefreshToken() === result.refreshToken) await clearSession();
  else if (getAccessToken() && getAccessToken() !== usedToken) return 'retry';
  return 'fail';
}

/**
 * The response body. Not JSON throws, unless `tolerate` (a failure the
 * caller opted in for, see nonJsonErrorAsApiError): then it reads as none.
 */
function parseBody(text: string, tolerate: boolean): unknown {
  if (!text) return null;
  if (!tolerate) return JSON.parse(text) as unknown;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  const { method = 'GET', body, accessToken, anonymous = false, _retried = false } = options;
  const headers: Record<string, string> = {
    ...options.headers,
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

  // A caller-supplied token is the caller's to renew.
  if (!anonymous && !accessToken && response.status === 401 && !_retried) {
    if ((await recoverFrom401(token)) === 'retry') {
      return apiRequest<T>(path, { ...options, _retried: true });
    }
  }

  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  const payload = parseBody(text, !response.ok && options.nonJsonErrorAsApiError === true);

  if (!response.ok) {
    const env = (payload as ErrorEnvelope | null) ?? {};
    // B1: 403 ACCOUNT_TYPE_REQUIRED from any route opens Choose your account
    // (unless the session has a newer token than this request carried).
    reportRefusal(response.status, env.code, token);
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

export type { ConditionalGetResult };

/**
 * Anonymous GET that revalidates a cached copy (If-None-Match; 304 →
 * `not-modified`) and gives up after CONDITIONAL_GET_TIMEOUT_MS — see
 * src/lib/conditional-get.ts. For public reads only (the skills taxonomy):
 * no token is sent, so there is no refresh dance. The payload is returned
 * unvalidated; the caller parses it.
 */
export function apiConditionalGet(path: string, etag: string | null): Promise<ConditionalGetResult> {
  return conditionalGet(`${API_BASE_URL}${path}`, etag);
}
