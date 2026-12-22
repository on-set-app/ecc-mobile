// =============================================================================
// Booking error codes — mirrored from the backend's ErrorCodes, plus the one
// parser that has to read a refusal's `params`.
// -----------------------------------------------------------------------------
// Its own module, not part of `booking-client.ts`, for the same reason
// `project-error-codes.ts` is: booking-client pulls in `api.ts`, which pulls
// in `expo-constants`, which jest cannot transform. Anything importing it
// leaves the tested surface.
//
// The error is matched structurally rather than with `instanceof ApiError`
// for exactly that reason.
// =============================================================================

export const BOOKING_ERROR_CODES = {
  /** 403 — source application not SHORTLISTED, role closed, not the owner. */
  NotAllowed: 'BOOKING_NOT_ALLOWED',
  /** 409 — the verb is illegal for the booking's current state. */
  InvalidTransition: 'BOOKING_INVALID_TRANSITION',
  /** 409 — issue attempted while another booking holds the same slot. */
  ActiveConflict: 'BOOKING_ACTIVE_CONFLICT',
  /** 409 — attestation on a booking that is not a completed paid one. */
  AttestationNotAllowed: 'BOOKING_ATTESTATION_NOT_ALLOWED',
  /** 409 — this booking has already been attested. */
  AttestationExists: 'BOOKING_ATTESTATION_EXISTS',
  /**
   * 403 — a block stands between the two sides, so no booking action works
   * (cancel, complete, accept, paid-on-time, rating). Same code on both
   * sides; it never says who blocked whom.
   */
  Closed: 'BOOKING_CLOSED',
} as const satisfies Record<string, string>;

export type BookingErrorCode =
  (typeof BOOKING_ERROR_CODES)[keyof typeof BOOKING_ERROR_CODES];

interface CodedError {
  code?: string;
  params?: Record<string, unknown>;
}

function asCodedError(value: unknown): CodedError | null {
  if (typeof value !== 'object' || value === null) return null;
  const e = value as Record<string, unknown>;
  if (typeof e.code !== 'string') return null;
  return e as CodedError;
}

/**
 * Q1 (P-34) — the shoot end date out of "you can't complete this yet".
 *
 * Completing early is refused with BOOKING_INVALID_TRANSITION carrying
 * `params.shootEnd`, which is the only thing separating it from every other
 * illegal transition (completing a declined booking, completing twice). The
 * date is what makes the message actionable — "after the shoot ends on 20
 * Nov" instead of "invalid transition" — so a refusal without one falls back
 * to the generic message rather than rendering "after the shoot ends on
 * undefined".
 *
 * Returns the raw ISO string; formatting belongs to the screen that has the
 * locale.
 */
export function parseCompleteTooEarly(value: unknown): string | null {
  const err = asCodedError(value);
  if (!err || err.code !== BOOKING_ERROR_CODES.InvalidTransition) return null;
  const shootEnd = err.params?.shootEnd;
  if (typeof shootEnd !== 'string' || shootEnd.length === 0) return null;
  return shootEnd;
}

/**
 * Simplification step 2: the refusal of any booking action while a block
 * stands. The screen shows "This booking is closed." (api-error-copy.ts)
 * and re-reads the booking, which now comes back with `closed: true` and
 * no actions.
 */
export function isBookingClosedError(value: unknown): boolean {
  return asCodedError(value)?.code === BOOKING_ERROR_CODES.Closed;
}

/**
 * 409 BOOKING_INVALID_TRANSITION: the booking is no longer where the action
 * needs it (the shoot plan: no longer ACCEPTED). The screen re-reads it.
 */
export function isBookingInvalidTransition(value: unknown): boolean {
  return asCodedError(value)?.code === BOOKING_ERROR_CODES.InvalidTransition;
}

/** What a refused "Confirm attendance" or "Mark shoot complete" means (B8). */
export type TalentShootStepRefusal =
  /** The last shoot day has not ended yet (complete only); the ISO date it waits for. */
  | { readonly kind: 'tooEarly'; readonly shootEnd: string }
  /** The booking is no longer ACCEPTED. */
  | { readonly kind: 'changed' }
  /** A block closed the booking. */
  | { readonly kind: 'closed' }
  /** Not this talent's booking, or gone. */
  | { readonly kind: 'gone' };

const NOT_FOUND_STATUS = 404;

/**
 * The talent's B8 actions are refused with 409 BOOKING_INVALID_TRANSITION
 * (with `params.shootEnd` when it is too early to mark the shoot done),
 * 403 BOOKING_CLOSED, or 404. Each gets a calm line of its own; anything
 * else is null and takes the screen's generic failure copy.
 */
export function talentShootStepRefusal(value: unknown): TalentShootStepRefusal | null {
  const shootEnd = parseCompleteTooEarly(value);
  if (shootEnd) return { kind: 'tooEarly', shootEnd };
  const err = asCodedError(value);
  if (err?.code === BOOKING_ERROR_CODES.InvalidTransition) return { kind: 'changed' };
  if (err?.code === BOOKING_ERROR_CODES.Closed) return { kind: 'closed' };
  if (typeof value === 'object' && value !== null && (value as { status?: unknown }).status === NOT_FOUND_STATUS) {
    return { kind: 'gone' };
  }
  return null;
}
