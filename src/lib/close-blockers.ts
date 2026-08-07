import { PROJECT_ERROR_CODES } from './project-error-codes';

// =============================================================================
// Close blockers — reading the 409 the server sends when a project cannot be
// closed because bookings are still live.
// -----------------------------------------------------------------------------
// The producer needs to know WHICH work is in the way, not that "something"
// is. The server names it in the error's `params`; this turns that untyped
// bag into something a screen can render, and returns null the moment the
// shape is not what we expect.
//
// Returning null rather than a partial list is the point. A close dialog that
// says "3 bookings are in the way" and lists two is worse than one that says
// "bookings are in the way" and lists none — the producer would go fix the
// two they can see and hit the same wall again.
//
// The error is matched structurally rather than with `instanceof ApiError`:
// `api.ts` pulls in `expo-constants`, and importing it here would put this
// module outside the jest testMatch surface.
// =============================================================================

/** The shape of a rejected request this parser cares about. */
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

export interface LiveBookingBlocker {
  bookingId: string;
  status: string;
  roleTitle: string;
  talentDisplayName: string;
}

export interface CloseBlockers {
  /** Every live booking, including the ones past the naming cap. */
  total: number;
  /** The named prefix. May be shorter than `total`. */
  named: LiveBookingBlocker[];
}

function isBlocker(value: unknown): value is LiveBookingBlocker {
  if (typeof value !== 'object' || value === null) return false;
  const b = value as Record<string, unknown>;
  return (
    typeof b.bookingId === 'string' &&
    typeof b.status === 'string' &&
    typeof b.roleTitle === 'string' &&
    typeof b.talentDisplayName === 'string'
  );
}

/**
 * Read the blocking bookings out of a failed close.
 *
 * Returns null for any error that is not this one, and for a malformed
 * payload. Callers fall back to the generic message.
 */
export function parseCloseBlockers(error: unknown): CloseBlockers | null {
  const coded = asCodedError(error);
  if (!coded || coded.code !== PROJECT_ERROR_CODES.HasLiveBookings) return null;

  const params = coded.params;
  if (typeof params !== 'object' || params === null) return null;

  const total = params.liveBookingCount;
  if (typeof total !== 'number' || !Number.isFinite(total) || total < 1) return null;

  const raw = params.blockers;
  if (!Array.isArray(raw)) return null;
  // One bad element invalidates the list — see the header. A blocker we
  // cannot render is a booking the producer will not go and deal with.
  if (!raw.every(isBlocker)) return null;

  return { total, named: raw };
}

/**
 * How many blocking bookings exist beyond the ones we can name.
 *
 * Kept separate from the parse so the copy layer can decide whether "and 4
 * more" is worth a line, rather than the parser deciding for it.
 */
export function unnamedBlockerCount(blockers: CloseBlockers): number {
  return Math.max(0, blockers.total - blockers.named.length);
}
