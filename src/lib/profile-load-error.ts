import { CREATE_PROJECT_ROUTE } from './producer-onboarding-flow';
import { CONTENT_HIDDEN_BY_MODERATION_CODE } from './profile-visibility';
import { VERIFY_PRODUCER_ROUTE } from './verification-routes';

// =============================================================================
// Why a talent profile would not open, in words a producer can act on.
// -----------------------------------------------------------------------------
// QA 2026-11-02: an unapproved producer opening a talent profile got the
// server's English text and no Back. Kept free of api.ts so it is testable.
//
// Owner's phone test 2026-12-17: "This profile doesn't exist or was removed."
// for a talent who exists. Cause, confirmed and fixed in ecc-backend #33:
// the talent profile reads (GET /v1/talents/:id, /v1/public/talents/:id and
// /credits) answered a plain 404 to every non-owner when the talent was not
// PUBLIC, the producer they applied to included. What the server sends now:
//   200                              — a producer with a non-withdrawn
//                                      application from the talent (any
//                                      visibility) or an ACCEPTED booking.
//   404 TALENT_PROFILE_UNAVAILABLE   — the profile exists but not for this
//                                      reader: blocked, moderation hide, minor
//                                      without guardian consent, only a
//                                      withdrawn application, or visibility
//                                      (Discover after the talent hid). A
//                                      block is deliberately indistinguishable.
//   404 NOT_FOUND (plain)            — the id is missing or soft-deleted.
//   403 PRODUCER_NOT_VERIFIED        — verify your account.
//   403 PRODUCER_NOT_APPROVED_FOR_SEARCH — verified, but the first project is
//                                      not approved yet: the Discover lock.
// =============================================================================

export type ProfileLoadError =
  | 'notVerified'
  | 'searchLocked'
  | 'unavailable'
  | 'notFound'
  | 'generic';

/** Server codes this module branches on (mirrored from the backend's ErrorCodes). */
export const PROFILE_LOAD_ERROR_CODES = {
  ProducerNotVerified: 'PRODUCER_NOT_VERIFIED',
  /** The Discover lock (first project not approved); also guards profiles. */
  ProducerNotApprovedForSearch: 'PRODUCER_NOT_APPROVED_FOR_SEARCH',
  /** 404: exists, but not for this reader (block included, on purpose). */
  TalentProfileUnavailable: 'TALENT_PROFILE_UNAVAILABLE',
} as const;

/** Codes that mean "exists, but not for you", whatever the status. */
const UNAVAILABLE_CODES: ReadonlySet<string> = new Set([
  PROFILE_LOAD_ERROR_CODES.TalentProfileUnavailable,
  CONTENT_HIDDEN_BY_MODERATION_CODE,
]);

const STATUS_FORBIDDEN = 403;
const STATUS_NOT_FOUND = 404;

export function profileLoadErrorKind(err: {
  readonly status?: number;
  readonly code?: string;
}): ProfileLoadError {
  if (err.code === PROFILE_LOAD_ERROR_CODES.ProducerNotVerified) return 'notVerified';
  if (err.code === PROFILE_LOAD_ERROR_CODES.ProducerNotApprovedForSearch) return 'searchLocked';
  if (err.code !== undefined && UNAVAILABLE_CODES.has(err.code)) return 'unavailable';
  // Any other refusal must not send the producer to verify or publish.
  if (err.status === STATUS_FORBIDDEN) return 'unavailable';
  // A plain 404 now really means the id is missing or soft-deleted.
  if (err.status === STATUS_NOT_FOUND) return 'notFound';
  return 'generic';
}

/** What the error state shows: copy keys and the one next step, if any. */
export interface ProfileLoadErrorView {
  /** Heading above the message, when the state has one. */
  titleKey: string | null;
  /** The message; null for `generic`, whose line comes from apiErrorCopy. */
  messageKey: string | null;
  cta: { labelKey: string; route: string } | null;
}

/**
 * Copy and action per kind. `searchLocked` reuses Discover's lock copy and
 * its "Create a project" action, the same answer to the same code.
 */
export function profileLoadErrorView(kind: ProfileLoadError): ProfileLoadErrorView {
  switch (kind) {
    case 'notVerified':
      return {
        titleKey: null,
        messageKey: 'profile.errors.talentLoad.notVerified',
        cta: { labelKey: 'projects.verifyBanner.cta', route: VERIFY_PRODUCER_ROUTE },
      };
    case 'searchLocked':
      return {
        titleKey: 'discover.locked.title',
        messageKey: 'discover.locked.body',
        cta: { labelKey: 'discover.locked.cta', route: CREATE_PROJECT_ROUTE },
      };
    case 'unavailable':
      return { titleKey: null, messageKey: 'profile.errors.talentLoad.unavailable', cta: null };
    case 'notFound':
      return { titleKey: null, messageKey: 'profile.errors.talentLoad.notFound', cta: null };
    case 'generic':
      return { titleKey: null, messageKey: null, cta: null };
  }
}

/** Statuses where trying again can work; shared with role-form.ts. */
export const STATUS_REQUEST_TIMEOUT = 408;
export const STATUS_TOO_MANY_REQUESTS = 429;
export const SERVER_ERROR_MIN_STATUS = 500;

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
