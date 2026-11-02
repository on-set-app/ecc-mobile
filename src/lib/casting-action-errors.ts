// =============================================================================
// Casting action errors — producer-side state refusals in plain words.
// -----------------------------------------------------------------------------
// QA 2026-11-02: state conflicts now come back as 409 with a specific code
// (the state slice). Each gets one sentence the producer can act on, instead
// of the server's English text. Kept free of api.ts so it stays testable.
// =============================================================================

export const CASTING_ACTION_ERROR_CODES = {
  /** Shortlist / pass / unshortlist from a status that no longer allows it. */
  ApplicationInvalidTransition: 'APPLICATION_INVALID_TRANSITION',
  /** Shortlist or tape request on a closed or unpublished call; offer on a closed role. */
  RoleNotOpen: 'ROLE_NOT_OPEN',
  /** Issue or accept when the application is no longer shortlisted. */
  BookingApplicationNotBookable: 'BOOKING_APPLICATION_NOT_BOOKABLE',
  /** Every seat on the role is booked. */
  BookingRoleFull: 'BOOKING_ROLE_FULL',
  /** An offer is already live for this applicant. */
  BookingActiveConflict: 'BOOKING_ACTIVE_CONFLICT',
  /** The booking moved on (accepted, declined, cancelled) before this action. */
  BookingInvalidTransition: 'BOOKING_INVALID_TRANSITION',
  /** The tape request was already answered or cancelled. */
  TapeRequestInvalidTransition: 'TAPE_REQUEST_INVALID_TRANSITION',
  /** 403 — the talent blocked this producer; the thread now reads CLOSED. */
  ThreadBlocked: 'THREAD_BLOCKED',
  /** 422 — the message was nothing but contact details, so nothing was sent. */
  MessageOnlyContact: 'MESSAGE_ONLY_CONTACT',
} as const satisfies Record<string, string>;

const MESSAGE_KEYS: Readonly<Record<string, string>> = {
  [CASTING_ACTION_ERROR_CODES.ApplicationInvalidTransition]:
    'applications.errors.invalidTransition',
  [CASTING_ACTION_ERROR_CODES.RoleNotOpen]: 'applications.errors.roleNotOpen',
  [CASTING_ACTION_ERROR_CODES.BookingApplicationNotBookable]: 'bookings.errors.notBookable',
  [CASTING_ACTION_ERROR_CODES.BookingRoleFull]: 'bookings.errors.roleFull',
  [CASTING_ACTION_ERROR_CODES.BookingActiveConflict]: 'bookings.errors.activeConflict',
  [CASTING_ACTION_ERROR_CODES.BookingInvalidTransition]: 'bookings.errors.invalidTransition',
  [CASTING_ACTION_ERROR_CODES.TapeRequestInvalidTransition]: 'tape.errors.invalidTransition',
  [CASTING_ACTION_ERROR_CODES.ThreadBlocked]: 'messaging.errors.threadBlocked',
  [CASTING_ACTION_ERROR_CODES.MessageOnlyContact]: 'messaging.errors.onlyContact',
};

/** The i18n key for a known refusal, or null so the caller uses its fallback. */
export function castingActionErrorKey(err: { readonly code?: string } | null): string | null {
  if (!err?.code) return null;
  return MESSAGE_KEYS[err.code] ?? null;
}

/**
 * The message to toast: the localized sentence for a known code, else the
 * caller's own localized fallback. Never the server's raw text.
 */
export function castingActionErrorMessage(
  err: unknown,
  t: (key: string) => string,
  fallbackKey: string,
): string {
  const coded =
    err && typeof err === 'object' && typeof (err as { code?: unknown }).code === 'string'
      ? (err as { code: string })
      : null;
  return t(castingActionErrorKey(coded) ?? fallbackKey);
}
