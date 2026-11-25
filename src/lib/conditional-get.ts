// =============================================================================
// Conditional GET with a timeout (production round 3) — the request behind
// the skills taxonomy refresh.
// -----------------------------------------------------------------------------
// Sends a cached copy's ETag as If-None-Match and reports 304 as
// `not-modified`. A bare fetch has no timeout: one hung request would hold
// the taxonomy store's in-flight refresh forever, and every later refresh
// would wait on it until the app restarts. So the request (body included)
// is aborted after CONDITIONAL_GET_TIMEOUT_MS, and the promise rejects at
// that point even if a fetch implementation ignores the abort signal.
//
// Pure (the fetch is injectable) so it runs under the node jest project;
// src/lib/api.ts binds it to the API base URL.
// =============================================================================

export const CONDITIONAL_GET_TIMEOUT_MS = 15_000;

const HTTP_NOT_MODIFIED = 304;

export type ConditionalGetResult =
  | { readonly status: 'not-modified' }
  | { readonly status: 'ok'; readonly etag: string | null; readonly payload: unknown };

export class ConditionalGetHttpError extends Error {
  constructor(readonly status: number) {
    super(`Request failed (${status})`);
    this.name = 'ConditionalGetHttpError';
  }
}

export class ConditionalGetTimeoutError extends Error {
  constructor(readonly timeoutMs: number) {
    super(`Request timed out after ${timeoutMs} ms`);
    this.name = 'ConditionalGetTimeoutError';
  }
}

export interface ConditionalGetOptions {
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}

/**
 * GET `url`, revalidating with `etag` when there is one. Resolves the
 * payload (parsed JSON, unvalidated) and the ETag it was served with, or
 * `not-modified`. Rejects on a non-2xx status, a network error, bad JSON or
 * the timeout.
 */
export async function conditionalGet(
  url: string,
  etag: string | null,
  options: ConditionalGetOptions = {},
): Promise<ConditionalGetResult> {
  const timeoutMs = options.timeoutMs ?? CONDITIONAL_GET_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (etag) headers['If-None-Match'] = etag;

  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new ConditionalGetTimeoutError(timeoutMs));
    }, timeoutMs);
  });

  const request = async (): Promise<ConditionalGetResult> => {
    const response = await fetchImpl(url, { method: 'GET', headers, signal: controller.signal });
    if (response.status === HTTP_NOT_MODIFIED) return { status: 'not-modified' };
    if (!response.ok) throw new ConditionalGetHttpError(response.status);
    const text = await response.text();
    return {
      status: 'ok',
      etag: response.headers.get('ETag'),
      payload: text ? (JSON.parse(text) as unknown) : null,
    };
  };

  try {
    return await Promise.race([request(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
