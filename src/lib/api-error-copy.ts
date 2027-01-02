import { CONSENT_ERROR_CODES } from '../shared/constants/consents';
import { ApiError } from './api';
import { APPLICATION_CLOSED_COPY_KEY } from './application-error-codes';
import { BOOKING_CLOSED_COPY_KEYS, THREAD_LOCK_COPY_KEYS } from './booking-closed';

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
  ACCOUNT_SUSPENDED: 'common.errors.codes.accountSuspended',
  THREAD_BLOCKED: 'common.errors.codes.threadBlocked',
  MESSAGE_ONLY_CONTACT: 'common.errors.codes.messageOnlyContact',
  APPLICATION_INVALID_TRANSITION: 'applications.errors.invalidTransition',
  BOOKING_ACTIVE_CONFLICT: 'bookings.errors.activeConflict',
  // Simplification step 2: any booking action while a block stands. The
  // same neutral line on both sides.
  BOOKING_CLOSED: BOOKING_CLOSED_COPY_KEYS.refused,
  // The producer's shortlist / reject / note while a block stands.
  APPLICATION_CLOSED: APPLICATION_CLOSED_COPY_KEY,
  // 409 to the producer posting into a thread a block closed (the talent
  // still gets THREAD_BLOCKED). Neutral: the lock bar's own line.
  THREAD_CLOSED: THREAD_LOCK_COPY_KEYS.closed,
  TALENT_BLOCK_LIMIT: 'block.errors.limit',
  // Round 4 set 3 (§3.2/§3.3). A form places PROJECT_TYPE_INVALID under its
  // type field (project-save-error.ts); this is the line anywhere else.
  PROJECT_TYPE_INVALID: 'projects.typePicker.errors.invalid',
  PROJECT_TYPE_DUPLICATE: 'projects.typePicker.errors.duplicate',
  PROJECT_TYPE_STALE_ORDER: 'projects.typePicker.errors.staleOrder',
  // Talent profile phase (contract B1/B5). MEDIA_SLOT_FULL carries params
  // {shotType, max}; its line says the max.
  MEDIA_SLOT_FULL: 'profile.gallery.errors.slotFull',
  MEDIA_INTRO_INVALID_KIND: 'profile.gallery.errors.introInvalidKind',
  MEDIA_SHOT_TYPE_INVALID_KIND: 'profile.gallery.errors.shotTypeInvalidKind',
  SAVED_TALENT_LIMIT: 'talentSaved.errors.limit',
  // Contract B5: a tick refused on its own (an old wording, or a kind the
  // endpoint does not take). Only an app update fixes either.
  [CONSENT_ERROR_CODES.KindNotAllowed]: 'consents.errors.kindNotAllowed',
  [CONSENT_ERROR_CODES.VersionUnknown]: 'consents.errors.versionUnknown',
  // UX phase B6 (project team): a member's permission does not allow the
  // action (the owner changed it), or the owner's account is on hold. The
  // screen says so and reads again (src/lib/project-team.ts).
  PROJECT_PERMISSION_DENIED: 'projectTeam.errors.permissionDenied',
  PROJECT_OWNER_UNAVAILABLE: 'projectTeam.errors.ownerUnavailable',
  // B7 (guardian switch on): a KID role, a child whose guardian's ID
  // verification (the consent) is not approved yet.
  TALENT_MINOR_CONSENT_REQUIRED: 'guardian.errors.consentRequired',
  // Editing and deleting one's own chat message (server #84).
  // MESSAGE_EDIT_WINDOW_CLOSED's reasons are below.
  MESSAGE_NOT_FOUND: 'messaging.edit.errors.notFound',
  MESSAGE_NOT_YOURS: 'messaging.edit.errors.notYours',
  MESSAGE_EDIT_WINDOW_CLOSED: 'messaging.edit.errors.windowExpired',
  MESSAGE_DELETED: 'messaging.edit.errors.deleted',
};

/**
 * Codes whose meaning is in `params.reason` (B7: who a role is for). Checked
 * before the code's own line; a reason not listed falls through to it.
 */
export const API_ERROR_REASON_COPY: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  APPLICATION_NOT_ALLOWED: {
    ROLE_FOR_MINORS: 'guardian.errors.roleForMinors',
    ROLE_FOR_ADULTS: 'guardian.errors.roleForAdults',
  },
  BOOKING_NOT_ALLOWED: {
    ROLE_FOR_MINORS: 'guardian.errors.offerRoleForMinors',
    ROLE_FOR_ADULTS: 'guardian.errors.offerRoleForAdults',
  },
  // The 15 minutes have passed, or a moderator hid the message.
  MESSAGE_EDIT_WINDOW_CLOSED: {
    EXPIRED: 'messaging.edit.errors.windowExpired',
    MODERATED: 'messaging.edit.errors.moderated',
  },
  // INVITATION_NOT_ALLOWED's reasons (AGE_GROUP_MISMATCH among them) name
  // the talent, so the invite sheet says them (invite-roles.ts).
};

/** The line for a refusal's `params.reason`, when this app knows it. */
export function apiErrorReasonKey(err: { readonly code?: string; readonly params?: Record<string, unknown> }): string | null {
  const byReason = err.code ? API_ERROR_REASON_COPY[err.code] : undefined;
  const reason = err.params?.reason;
  if (!byReason || typeof reason !== 'string' || !Object.hasOwn(byReason, reason)) return null;
  return byReason[reason] ?? null;
}

/**
 * The same codes as the producer meets them (QA 2026-11-02, producer slice):
 * a producer shortlists and sends offers, so "this offer
 * can't be accepted" or "this call isn't taking applications" reads wrong
 * on their side. Used instead of the shared line when `audience` is
 * `'producer'`; codes not listed here fall through to the shared map.
 */
export const PRODUCER_API_ERROR_CODE_COPY: Readonly<Record<string, string>> = {
  ROLE_NOT_OPEN: 'applications.errors.roleNotOpen',
  BOOKING_APPLICATION_NOT_BOOKABLE: 'bookings.errors.notBookable',
  BOOKING_ROLE_FULL: 'bookings.errors.roleFull',
  BOOKING_INVALID_TRANSITION: 'bookings.errors.invalidTransition',
  THREAD_BLOCKED: 'messaging.errors.threadBlocked',
  MESSAGE_ONLY_CONTACT: 'messaging.errors.onlyContact',
  // B7: the offer waits for the guardian's ID verification.
  TALENT_MINOR_CONSENT_REQUIRED: 'guardian.errors.offerConsentRequired',
};

export const API_ERROR_AUDIENCES = {
  PRODUCER: 'producer',
} as const satisfies Record<string, string>;

export type ApiErrorAudience = (typeof API_ERROR_AUDIENCES)[keyof typeof API_ERROR_AUDIENCES];

/** The audience for a signed-in role: producers get producer-worded copy. */
export function apiErrorAudienceFor(role: string | undefined): ApiErrorAudience | undefined {
  return role === 'PRODUCER' ? API_ERROR_AUDIENCES.PRODUCER : undefined;
}

function codeCopyKey(code: string, audience: ApiErrorAudience | undefined): string | undefined {
  if (audience === API_ERROR_AUDIENCES.PRODUCER) {
    const producerKey = PRODUCER_API_ERROR_CODE_COPY[code];
    if (producerKey) return producerKey;
  }
  return API_ERROR_CODE_COPY[code];
}

/**
 * The params a code's line interpolates, and the line to use when one of
 * them is missing. Only these keys reach `t`, so a server param named
 * `count`, `context`, `lng` or `defaultValue` can't steer i18next.
 */
export const API_ERROR_CODE_PARAMS: Readonly<
  Record<string, { readonly keys: readonly string[]; readonly missingKey: string }>
> = {
  MEDIA_SLOT_FULL: { keys: ['max'], missingKey: 'profile.gallery.errors.slotFullNoMax' },
};

/** The line for a known code, with only its expected, plain params. */
function codeCopy(code: string, codeKey: string, params: ApiError['params'], t: ApiErrorTranslate): string {
  const spec = API_ERROR_CODE_PARAMS[code];
  if (!spec) return t(codeKey);
  const picked: Record<string, string | number> = {};
  for (const key of spec.keys) {
    const value = params?.[key];
    if (typeof value === 'number' && Number.isFinite(value)) picked[key] = value;
    else if (typeof value === 'string' && value.trim() !== '') picked[key] = value;
    else return t(spec.missingKey);
  }
  return t(codeKey, picked);
}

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
  /** Whose words to use for a known code; the shared copy when omitted. */
  audience?: ApiErrorAudience;
}

/**
 * The translate function. A known code's line gets only the params listed
 * for it in API_ERROR_CODE_PARAMS ("up to {{max}}").
 */
export type ApiErrorTranslate = (key: string, options?: Record<string, unknown>) => string;

export function apiErrorCopy(
  err: unknown,
  t: ApiErrorTranslate,
  {
    lang = currentLocale() === 'en' ? 'en' : 'ar',
    fallbackKey,
    notFoundKey,
    audience,
  }: ApiErrorCopyOptions,
): string {
  if (!(err instanceof ApiError)) return t(API_ERROR_COPY_KEYS.NETWORK);
  const reasonKey = apiErrorReasonKey(err);
  if (reasonKey) return t(reasonKey);
  const codeKey = err.code ? codeCopyKey(err.code, audience) : undefined;
  if (err.code && codeKey) return codeCopy(err.code, codeKey, err.params, t);
  if (err.status === NOT_FOUND_STATUS) return t(notFoundKey ?? API_ERROR_COPY_KEYS.NOT_FOUND);
  if (err.status >= SERVER_ERROR_MIN_STATUS) return t(API_ERROR_COPY_KEYS.SERVER);
  if (err.code === VALIDATION_FAILED_CODE) return t(fallbackKey);
  const message = err.message.trim();
  if (message && (lang === 'en' || ARABIC_SCRIPT.test(message))) return message;
  return t(fallbackKey);
}
