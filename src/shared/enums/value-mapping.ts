import {
  AvailabilityStatuses,
  GenderIdentityValues,
  StoredGenderValues,
  type AvailabilityStatus,
  type Gender,
  type GenderIdentity,
  type ProfileVisibility,
  type ProfileVisibilityInput,
  type StoredGender,
  type TravelReadiness,
  type TravelReadinessInput,
} from './index';

// =============================================================================
// Old → new value mapping (UX phase B3a, ecc-backend PR #58). THE one place.
// -----------------------------------------------------------------------------
// A server stores every value as sent, old or new, until a later migration
// rewrites the old ones; a server from before B3a only knows the old lists.
// So the app reads every value through the functions below, and writes the
// old value only to a server that does not know the new lists.
//
// | List         | Old value                       | Reads as                        |
// |--------------|---------------------------------|---------------------------------|
// | Gender       | OTHER                           | PREFER_NOT_TO_SAY (identity)    |
// | Availability | BUSY until D, D today or later  | NOT_AVAILABLE, from D + 1       |
// |              | BUSY until a past day / no day  | OPEN                            |
// |              | NOT_LOOKING                     | NOT_AVAILABLE, no date          |
// | Travel       | INTERNATIONAL                   | ALL_EGYPT                       |
// | Visibility   | APPLICATIONS_ONLY               | HIDDEN                          |
//
// Writing to a server before B3a (the reverse, only where it is exact):
//   HIDDEN → APPLICATIONS_ONLY (the old value with the new meaning: out of
//   search, open to the producers the talent applied to, applying allowed);
//   NOT_AVAILABLE from F → BUSY until F − 1; NOT_AVAILABLE with no date →
//   NOT_LOOKING; NON_BINARY and PREFER_NOT_TO_SAY → OTHER. LIMITED,
//   SELECTED_GOVERNORATES and VERIFIED_PRODUCERS have no old value: the app
//   does not offer them to such a server.
//
// The coercers take `unknown`: responses are not parsed at runtime, so a
// value a newer server adds reads as null ("unknown"), never as a raw enum.
// The mapping may still change after the owner's answers (open question on
// PR #58); change it here and in value-mapping.test.ts only.
// =============================================================================

function oneOf<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (values as readonly string[]).includes(value);
}

// -----------------------------------------------------------------------------
// Gender
// -----------------------------------------------------------------------------

/** The `gender` key for an identity (or any stored value): the two finer answers read OTHER. */
export function genderOf(value: StoredGender): Gender {
  return value === 'MALE' || value === 'FEMALE' ? value : 'OTHER';
}

/** The identity a stored value reads as: OTHER never said which, so PREFER_NOT_TO_SAY. */
export function genderIdentityOf(value: unknown): GenderIdentity | null {
  if (!oneOf(StoredGenderValues, value)) return null;
  return value === 'OTHER' ? 'PREFER_NOT_TO_SAY' : value;
}

/**
 * A profile's identity: the new optional key when the server sends one,
 * else what `gender` reads as. Null when neither is known.
 */
export function viewGenderIdentity(view: {
  readonly gender?: unknown;
  readonly genderIdentity?: unknown;
}): GenderIdentity | null {
  if (oneOf(GenderIdentityValues, view.genderIdentity)) return view.genderIdentity;
  return genderIdentityOf(view.gender);
}

// -----------------------------------------------------------------------------
// Visibility and travel
// -----------------------------------------------------------------------------

export function coerceProfileVisibility(value: unknown): ProfileVisibility | null {
  switch (value) {
    case 'PUBLIC':
    case 'VERIFIED_PRODUCERS':
    case 'HIDDEN':
      return value;
    case 'APPLICATIONS_ONLY':
      return 'HIDDEN';
    default:
      return null;
  }
}

export function coerceTravelReadiness(value: unknown): TravelReadiness | null {
  switch (value) {
    case 'ALL_EGYPT':
    case 'OWN_GOVERNORATE':
    case 'SELECTED_GOVERNORATES':
      return value;
    case 'INTERNATIONAL':
      return 'ALL_EGYPT';
    default:
      return null;
  }
}

/** The value a server before B3a takes for a visibility; null when it has none. */
export function legacyProfileVisibility(value: ProfileVisibility): ProfileVisibilityInput | null {
  switch (value) {
    case 'PUBLIC':
      return 'PUBLIC';
    case 'HIDDEN':
      return 'APPLICATIONS_ONLY';
    default:
      return null;
  }
}

/** The value a server before B3a takes for a travel answer; null when it has none. */
export function legacyTravelReadiness(value: TravelReadiness): TravelReadinessInput | null {
  return value === 'SELECTED_GOVERNORATES' ? null : value;
}

// -----------------------------------------------------------------------------
// Availability
// -----------------------------------------------------------------------------

/** `day` + `delta` days, `YYYY-MM-DD` in and out (no timezone involved). */
export function shiftCalendarDay(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

export interface EffectiveAvailability {
  readonly status: AvailabilityStatus;
  /** `YYYY-MM-DD`, after today; only with LIMITED or NOT_AVAILABLE. */
  readonly availableFrom: string | null;
}

/**
 * The work status as it reads today (`today` is the platform day,
 * `YYYY-MM-DD`). Old values map as in the table above; a new status whose
 * `availableFrom` has come reads OPEN, as the server reads it. Null when the
 * status is absent or unknown.
 */
export function effectiveAvailability(
  view: {
    readonly availabilityStatus?: unknown;
    readonly availableFrom?: string | null;
    readonly busyUntil?: string | null;
  },
  today: string,
): EffectiveAvailability | null {
  const open: EffectiveAvailability = { status: AvailabilityStatuses.OPEN, availableFrom: null };
  switch (view.availabilityStatus) {
    case 'OPEN':
      return open;
    case 'LIMITED':
    case 'NOT_AVAILABLE': {
      const from = view.availableFrom ?? null;
      if (from !== null && from <= today) return open;
      return { status: view.availabilityStatus, availableFrom: from };
    }
    case 'BUSY': {
      const until = view.busyUntil ?? null;
      if (until === null || until < today) return open;
      return { status: AvailabilityStatuses.NOT_AVAILABLE, availableFrom: shiftCalendarDay(until, 1) };
    }
    case 'NOT_LOOKING':
      return { status: AvailabilityStatuses.NOT_AVAILABLE, availableFrom: null };
    default:
      return null;
  }
}

/** The old status fields for a server before B3a; null for LIMITED (no old value). */
export function legacyAvailability(
  value: EffectiveAvailability,
): { readonly availabilityStatus: 'OPEN' | 'BUSY' | 'NOT_LOOKING'; readonly busyUntil?: string } | null {
  switch (value.status) {
    case 'OPEN':
      return { availabilityStatus: 'OPEN' };
    case 'NOT_AVAILABLE':
      return value.availableFrom === null
        ? { availabilityStatus: 'NOT_LOOKING' }
        : { availabilityStatus: 'BUSY', busyUntil: shiftCalendarDay(value.availableFrom, -1) };
    default:
      return null;
  }
}
