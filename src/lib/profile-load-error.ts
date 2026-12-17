import { CONTENT_HIDDEN_BY_MODERATION_CODE } from './profile-visibility';
import type { ProfileOpenedFrom } from './talent-profile-route';

// =============================================================================
// Why a talent profile would not open, in words a producer can act on.
// -----------------------------------------------------------------------------
// QA 2026-11-02: an unapproved producer opening a talent profile got the
// server's English text and no Back. Kept free of api.ts so it is testable.
//
// Owner's phone test 2026-12-17: "This profile doesn't exist or was removed."
// for a talent who exists. Cause, confirmed by the backend (ecc-backend #33):
// GET /v1/public/talents/:id answered 404 to every non-owner when the talent
// was not PUBLIC, including the producer they had applied to. #33 lets that
// producer through (APPLICATIONS_ONLY with a live application; HIDDEN or
// APPLICATIONS_ONLY after an ACCEPTED booking). The server still answers 404
// on purpose for a blocked producer, a HIDDEN talent with no accepted
// booking, a withdrawn-only application, a moderation hide or soft delete, a
// minor without guardian consent, and a User id in place of the profile id.
// So a 404 from an entry that proves the talent existed (an application, a
// search row) reads "not available to you", never "doesn't exist".
//
// The two producer gates are 403s with a code, and both read "verify to
// view": PRODUCER_NOT_VERIFIED and PRODUCER_NOT_APPROVED_FOR_SEARCH.
// =============================================================================

export type ProfileLoadError = 'notVerified' | 'unavailable' | 'notFound' | 'generic';

/** Server codes this module branches on (mirrored from the backend's ErrorCodes). */
export const PROFILE_LOAD_ERROR_CODES = {
  ProducerNotVerified: 'PRODUCER_NOT_VERIFIED',
  /** The search lock: also guards talent profiles and credits (403). */
  ProducerNotApprovedForSearch: 'PRODUCER_NOT_APPROVED_FOR_SEARCH',
} as const;

/** Producer gates whose answer is "verify your account", never "missing". */
const VERIFY_TO_VIEW_CODES: ReadonlySet<string> = new Set([
  PROFILE_LOAD_ERROR_CODES.ProducerNotVerified,
  PROFILE_LOAD_ERROR_CODES.ProducerNotApprovedForSearch,
]);

/** Codes that mean "exists, but not for you", whatever the status. */
const UNAVAILABLE_CODES: ReadonlySet<string> = new Set([CONTENT_HIDDEN_BY_MODERATION_CODE]);

const STATUS_FORBIDDEN = 403;
const STATUS_NOT_FOUND = 404;

export function profileLoadErrorKind(
  err: { readonly status?: number; readonly code?: string },
  from?: ProfileOpenedFrom,
): ProfileLoadError {
  // A producer who is not verified (or not yet approved for search) is
  // refused talent profiles: send them to verify. Other refusals must not.
  if (err.code !== undefined && VERIFY_TO_VIEW_CODES.has(err.code)) return 'notVerified';
  if (err.code !== undefined && UNAVAILABLE_CODES.has(err.code)) return 'unavailable';
  if (err.status === STATUS_FORBIDDEN) return 'unavailable';
  if (err.status === STATUS_NOT_FOUND) {
    // Known entry points prove the talent existed; only an unknown one (a
    // notice, a stale link) may say the profile is gone.
    return from === undefined ? 'notFound' : 'unavailable';
  }
  return 'generic';
}

const STATUS_REQUEST_TIMEOUT = 408;
const STATUS_TOO_MANY_REQUESTS = 429;
const SERVER_ERROR_MIN_STATUS = 500;

/**
 * Whether trying again can change the answer: no reply or an unreadable body
 * (anything without an HTTP status), a timeout, rate limiting or a 5xx. A
 * 4xx answer is final, so the screen offers only Back.
 */
export function isRetryableProfileLoad(err: unknown): boolean {
  const status =
    typeof err === 'object' && err !== null ? (err as { status?: unknown }).status : undefined;
  if (typeof status !== 'number') return true;
  return (
    status >= SERVER_ERROR_MIN_STATUS ||
    status === STATUS_REQUEST_TIMEOUT ||
    status === STATUS_TOO_MANY_REQUESTS
  );
}
