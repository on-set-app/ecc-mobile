import { CONTENT_HIDDEN_BY_MODERATION_CODE } from './profile-visibility';
import type { ProfileOpenedFrom } from './talent-profile-route';

// =============================================================================
// Why a talent profile would not open, in words a producer can act on.
// -----------------------------------------------------------------------------
// QA 2026-11-02: an unapproved producer opening a talent profile got the
// server's English text and no Back. Kept free of api.ts so it is testable.
//
// Owner's phone test 2026-12-17: "This profile doesn't exist or was removed."
// for a talent who exists. Likely cause (backend unconfirmed):
// GET /v1/public/talents/:id answers 404 to every non-owner when the talent is
// not PUBLIC (profile-visibility.ts), so a producer opening an
// APPLICATIONS_ONLY or HIDDEN applicant gets a 404. An application, or a
// search row the producer just saw, proves the talent existed, so from there
// a 404 reads "not available to you", never "doesn't exist". This is a
// stopgap for the copy: the profile still doesn't open until the backend
// lets the producer through.
// =============================================================================

export type ProfileLoadError = 'notVerified' | 'unavailable' | 'notFound' | 'generic';

const PRODUCER_NOT_VERIFIED = 'PRODUCER_NOT_VERIFIED';

/** Codes that mean "exists, but not for you", whatever the status. */
const UNAVAILABLE_CODES: ReadonlySet<string> = new Set([CONTENT_HIDDEN_BY_MODERATION_CODE]);

const STATUS_FORBIDDEN = 403;
const STATUS_NOT_FOUND = 404;

export function profileLoadErrorKind(
  err: { readonly status?: number; readonly code?: string },
  from?: ProfileOpenedFrom,
): ProfileLoadError {
  // A producer who is not verified yet is refused talent profiles; other
  // refusals (a block, the search lock) must not send them to verify.
  if (err.code === PRODUCER_NOT_VERIFIED) return 'notVerified';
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
