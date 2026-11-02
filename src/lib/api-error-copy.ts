import { ApiError } from './api';

// =============================================================================
// User-facing copy for a failed request (QA 2026-11-02).
// -----------------------------------------------------------------------------
// Screens used to render `err.message` straight from the server, which is
// English developer text: "Role not found", "Thread not found", "Internal
// server error" — on an Arabic screen, with no way out. This maps the
// failure to localized copy:
//   - 404       → "this isn't available any more" (or a screen's own line)
//   - 5xx       → "something went wrong on our side"
//   - no reply  → "check your connection"
//   - other 4xx → the server's message when the reader can read it (English
//                 UI, or a message that is already Arabic), else the
//                 screen's fallback.
// =============================================================================

export const API_ERROR_COPY_KEYS = {
  NOT_FOUND: 'common.errors.notFound',
  SERVER: 'common.errors.server',
  NETWORK: 'common.errors.network',
} as const satisfies Record<string, string>;

const SERVER_ERROR_MIN_STATUS = 500;
const NOT_FOUND_STATUS = 404;
const ARABIC_SCRIPT = /[؀-ۿ]/;

let currentLocale: () => string = () => 'ar';

/** Wired once by `src/i18n` so call sites need not pass the language. */
export function registerApiErrorCopyLocale(getter: () => string): void {
  currentLocale = getter;
}

export interface ApiErrorCopyOptions {
  /** Defaults to the app's current language. */
  lang?: 'ar' | 'en';
  /** Screen-specific copy for anything without a better match. */
  fallbackKey: string;
  /** Screen-specific not-found line ("This role is no longer open"). */
  notFoundKey?: string;
}

export function apiErrorCopy(
  err: unknown,
  t: (key: string) => string,
  { lang = currentLocale() === 'en' ? 'en' : 'ar', fallbackKey, notFoundKey }: ApiErrorCopyOptions,
): string {
  if (!(err instanceof ApiError)) return t(API_ERROR_COPY_KEYS.NETWORK);
  if (err.status === NOT_FOUND_STATUS) return t(notFoundKey ?? API_ERROR_COPY_KEYS.NOT_FOUND);
  if (err.status >= SERVER_ERROR_MIN_STATUS) return t(API_ERROR_COPY_KEYS.SERVER);
  const message = err.message.trim();
  if (message && (lang === 'en' || ARABIC_SCRIPT.test(message))) return message;
  return t(fallbackKey);
}
