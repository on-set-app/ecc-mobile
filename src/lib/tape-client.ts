import type {
  CreateTapeRequestInput,
  DeclineTapeInput,
  ListTapeRequestsQuery,
  SubmitTapeInput,
  TapeRequestListResult,
  TapeRequestView,
} from '../shared/dto/tape-request';
import { apiRequest } from './api';

// =============================================================================
// Tape-request client SDK (Sprint 11 — self-tape requests).
// -----------------------------------------------------------------------------
// Producer requests + cancels; talent submits or declines. Both sides can
// list the history for one application. Errors map to ApiError.code:
//   TAPE_REQUEST_NOT_ALLOWED       (403) — application not SUBMITTED/SHORTLISTED
//   TAPE_REQUEST_EXISTS            (409) — an open (REQUESTED) request already
//                                          exists for this application
//   TAPE_REQUEST_INVALID_TRANSITION(409) — submit/decline/cancel raced a
//                                          state change; refetch to recover
//   MEDIA_UPLOAD_MISMATCH          (409) — tapeKey/thumbKey not under the
//                                          caller's tape/thumb prefix
// =============================================================================

export const TAPE_ERROR_CODES = {
  NotAllowed: 'TAPE_REQUEST_NOT_ALLOWED',
  Exists: 'TAPE_REQUEST_EXISTS',
  InvalidTransition: 'TAPE_REQUEST_INVALID_TRANSITION',
  UploadMismatch: 'MEDIA_UPLOAD_MISMATCH',
} as const satisfies Record<string, string>;

// ----- Producer surface ------------------------------------------------------

export function createTapeRequest(
  applicationId: string,
  input: CreateTapeRequestInput,
): Promise<TapeRequestView> {
  return apiRequest<TapeRequestView>(
    `/applications/${encodeURIComponent(applicationId)}/tape-requests`,
    { method: 'POST', body: input },
  );
}

export function cancelTapeRequest(id: string): Promise<TapeRequestView> {
  return apiRequest<TapeRequestView>(
    `/tape-requests/${encodeURIComponent(id)}/cancel`,
    { method: 'POST' },
  );
}

/**
 * First-playback receipt (ON-SET Phase 5). Write-once and idempotent
 * server-side, so callers may fire it on every play without guarding — and
 * should ignore failures: a missing receipt must never break playback.
 */
export function markTapeWatched(id: string): Promise<void> {
  return apiRequest<void>(
    `/tape-requests/${encodeURIComponent(id)}/watched`,
    { method: 'POST' },
  );
}

// ----- Shared surface --------------------------------------------------------

/** Full tape-request history for one application, newest first. */
export function listApplicationTapeRequests(
  applicationId: string,
): Promise<TapeRequestView[]> {
  return apiRequest<TapeRequestView[]>(
    `/applications/${encodeURIComponent(applicationId)}/tape-requests`,
    { method: 'GET' },
  );
}

// ----- Talent surface --------------------------------------------------------

/**
 * Tape requests for the current talent, paginated. Omitting `status` keeps
 * the open (REQUESTED) inbox; the Tapes hub passes SUBMITTED for its Sent
 * segment.
 */
export function listMyTapeRequests(
  query: Partial<ListTapeRequestsQuery> = {},
): Promise<TapeRequestListResult> {
  const search = new URLSearchParams();
  if (query.status) search.set('status', query.status);
  if (query.cursor) search.set('cursor', query.cursor);
  if (query.limit !== undefined) search.set('limit', String(query.limit));
  const qs = search.toString();
  return apiRequest<TapeRequestListResult>(`/tape-requests/me${qs ? `?${qs}` : ''}`, {
    method: 'GET',
  });
}

export function submitTape(
  id: string,
  input: SubmitTapeInput,
): Promise<TapeRequestView> {
  return apiRequest<TapeRequestView>(
    `/tape-requests/${encodeURIComponent(id)}/submit`,
    { method: 'POST', body: input },
  );
}

export function declineTape(
  id: string,
  input: DeclineTapeInput = {},
): Promise<TapeRequestView> {
  return apiRequest<TapeRequestView>(
    `/tape-requests/${encodeURIComponent(id)}/decline`,
    { method: 'POST', body: input },
  );
}
