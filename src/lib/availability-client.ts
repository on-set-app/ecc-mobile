import type { UnavailableDaysResult } from '../shared/dto/availability';
import { apiRequest } from './api';

// =============================================================================
// Unavailable-days client (ON-SET Phase 8).
// -----------------------------------------------------------------------------
// The talent's own "I'm not free these days" calendar. Three verbs on one
// path, all scoped to `me`:
//
//   GET    ?from=&to=   read a window (both bounds required)
//   PUT    {days}       block — ADDITIVE, never a replace
//   DELETE {days}       unblock
//
// Two things about this endpoint that are easy to get wrong:
//
//   1. **PUT is additive.** It does not replace the set. A screen rendering
//      September must not be able to wipe October by sending only what it can
//      see.
//   2. **DELETE carries a body and answers 200, not 204.** Sixty dates in a
//      query string hits proxy URL limits and lands in access logs. The
//      response echoes the days that were unblocked.
//
// Both writes are idempotent: blocking an already-blocked day and unblocking
// a free one are successes. The user's intent is already satisfied, and an
// error on a second tap would be a lie about the state of their calendar.
//
// Query strings are assembled field by field rather than derived from the
// request schema — the mobile tree is on zod v4, where `.partial()` preserves
// `.default()`, so a shape derived from a defaulted schema silently ships
// defaults the user never chose. This has bitten twice.
// =============================================================================

/**
 * Read the blocked days inside an inclusive `YYYY-MM-DD` range.
 *
 * Errors: VALIDATION_ERROR (400) when the range is inverted or wider than
 * UNAVAILABLE_DAYS_MAX_RANGE_DAYS.
 */
export function listUnavailableDays(range: {
  from: string;
  to: string;
}): Promise<UnavailableDaysResult> {
  const search = new URLSearchParams();
  search.set('from', range.from);
  search.set('to', range.to);
  return apiRequest<UnavailableDaysResult>(
    `/talents/me/unavailable-days?${search.toString()}`,
    { method: 'GET' },
  );
}

/**
 * Block days. Additive and idempotent; the response echoes what is now
 * blocked from this request's set.
 *
 * An empty list resolves without a request. The server requires at least one
 * day, so sending nothing would be a guaranteed 400 — and "the user selected
 * no days" is a no-op, not an error to surface. Callers batching a long
 * selection should chunk with `chunkDays` first; the server caps a single
 * request at UNAVAILABLE_DAYS_MAX_PER_REQUEST.
 */
export function blockUnavailableDays(
  days: readonly string[],
): Promise<UnavailableDaysResult> {
  if (days.length === 0) return Promise.resolve({ days: [] });
  return apiRequest<UnavailableDaysResult>('/talents/me/unavailable-days', {
    method: 'PUT',
    body: { days: [...days] },
  });
}

/** Unblock days. Same body, same idempotence; answers 200 with the echo. */
export function unblockUnavailableDays(
  days: readonly string[],
): Promise<UnavailableDaysResult> {
  if (days.length === 0) return Promise.resolve({ days: [] });
  return apiRequest<UnavailableDaysResult>('/talents/me/unavailable-days', {
    method: 'DELETE',
    body: { days: [...days] },
  });
}
