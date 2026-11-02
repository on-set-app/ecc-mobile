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
//   - known code → its own copy (ROLE_NOT_OPEN, BOOKING_ROLE_FULL, …)
//   - VALIDATION_FAILED (incl. a malformed id) → the screen's fallback
//   - other 4xx → the server's message when the reader can read it (English
//                 UI, or a message that is already Arabic), else the
//                 screen's fallback.
// =============================================================================

export const API_ERROR_COPY_KEYS = {
  NOT_FOUND: 'common.errors.notFound',
  SERVER: 'common.errors.server',
  NETWORK: 'common.errors.network',
} as const satisfies Record<string, string>;

/**
 * Server codes with a known meaning, mapped to copy that says what happened
 * and what to do. Checked before the status, so a 409 for "the offer was
 * already answered" never falls back to the server's English.
 */
export const API_ERROR_CODE_COPY: Readonly<Record<string, string>> = {
  ROLE_NOT_OPEN: 'common.errors.codes.roleNotOpen',
  APPLICATION_EXISTS: 'applications.errors.alreadyApplied',
  BOOKING_APPLICATION_NOT_BOOKABLE: 'common.errors.codes.notBookable',
  BOOKING_ROLE_FULL: 'common.errors.codes.roleFull',
  BOOKING_INVALID_TRANSITION: 'common.errors.codes.offerAlreadyDecided',
  TAPE_REQUEST_INVALID_TRANSITION: 'common.errors.codes.tapeAlreadyDecided',
  ACCOUNT_SUSPENDED: 'common.errors.codes.accountSuspended',
  THREAD_BLOCKED: 'common.errors.codes.threadBlocked',
  MESSAGE_ONLY_CONTACT: 'common.errors.codes.messageOnlyContact',
};

/** A 400 from the generic validation pipe: never show its developer text. */
const VALIDATION_FAILED_CODE = 'VALIDATION_FAILED';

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
  const codeKey = err.code ? API_ERROR_CODE_COPY[err.code] : undefined;
  if (codeKey) return t(codeKey);
  if (err.status === NOT_FOUND_STATUS) return t(notFoundKey ?? API_ERROR_COPY_KEYS.NOT_FOUND);
  if (err.status >= SERVER_ERROR_MIN_STATUS) return t(API_ERROR_COPY_KEYS.SERVER);
  if (err.code === VALIDATION_FAILED_CODE) return t(fallbackKey);
  const message = err.message.trim();
  if (message && (lang === 'en' || ARABIC_SCRIPT.test(message))) return message;
  return t(fallbackKey);
}
