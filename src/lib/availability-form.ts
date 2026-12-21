import {
  isAvailableFromDay,
  platformToday,
  UpdateTalentProfileInput,
  type TalentPublicView,
} from '../shared/dto/talent';
import type { AvailabilityStatus, TravelReadiness } from '../shared/enums';
import {
  coerceTravelReadiness,
  effectiveAvailability,
  legacyAvailability,
  legacyTravelReadiness,
} from '../shared/enums/value-mapping';
import { EgyptGovernorates } from '../shared/taxonomy/egypt';

// =============================================================================
// The availability editor (UX phase B3a), as pure form logic: work status,
// the day the talent is open from, and how far they travel (with the chosen
// governorates).
//   - The status reads through the mapping (value-mapping.ts): an old BUSY
//     or NOT_LOOKING opens as NOT_AVAILABLE, with its day where it has one.
//   - availableFrom goes only with LIMITED or NOT_AVAILABLE, from tomorrow to
//     366 days ahead (Cairo); with no day it is "until I change it".
//   - Travel: SELECTED_GOVERNORATES needs at least one governorate; the
//     other answers send an empty list.
//   - A server before B3a gets the old values (legacyAvailability,
//     legacyTravelReadiness) and no travelGovernorates; the editor does not
//     offer LIMITED or SELECTED_GOVERNORATES to it (offeredValues).
// =============================================================================

export interface AvailabilityDraft {
  readonly status: AvailabilityStatus;
  /** `YYYY-MM-DD`, or null for "until I change it". Kept while OPEN is picked, sent only without it. */
  readonly availableFrom: string | null;
  readonly travel: TravelReadiness | null;
  /** The chosen governorates, in the governorate list's order. */
  readonly governorates: readonly string[];
}

/** availableFrom: outside tomorrow…366 days · governorates: none chosen for SELECTED_GOVERNORATES. */
export type AvailabilityErrors = Partial<{ availableFrom: 'window'; governorates: 'empty' }>;

type AvailabilitySource = Pick<
  TalentPublicView,
  'availabilityStatus' | 'availableFrom' | 'busyUntil' | 'travelReadiness' | 'travelGovernorates'
>;

const GOVERNORATE_ORDER: readonly string[] = EgyptGovernorates;

function inGovernorateOrder(values: Iterable<string>): string[] {
  const set = new Set(values);
  return GOVERNORATE_ORDER.filter((g) => set.has(g));
}

export function availabilityDraft(profile: AvailabilitySource, now: Date = new Date()): AvailabilityDraft {
  const availability = effectiveAvailability(profile, platformToday(now));
  const travel = coerceTravelReadiness(profile.travelReadiness);
  return {
    status: availability?.status ?? 'OPEN',
    availableFrom: availability?.availableFrom ?? null,
    travel,
    governorates: travel === 'SELECTED_GOVERNORATES' ? inGovernorateOrder(profile.travelGovernorates ?? []) : [],
  };
}

/** Whether the "available from" day applies to a status. */
export function takesAvailableFrom(status: AvailabilityStatus): boolean {
  return status !== 'OPEN';
}

/** Add or remove one governorate, keeping the list's order. */
export function toggleGovernorate(selected: readonly string[], governorate: string): string[] {
  const next = new Set(selected);
  if (next.has(governorate)) next.delete(governorate);
  else next.add(governorate);
  return inGovernorateOrder(next);
}

/**
 * The PATCH /talents/me body. `knowsNewLists`: the server knows the B3a
 * lists (knowsValueLists); otherwise the old values go, and a choice that
 * has none refuses (the editor never offers it).
 */
export function checkAvailability(
  draft: AvailabilityDraft,
  knowsNewLists: boolean,
  now: Date = new Date(),
): { readonly ok: true; readonly patch: UpdateTalentProfileInput } | { readonly ok: false; readonly errors: AvailabilityErrors } {
  const errors: { availableFrom?: 'window'; governorates?: 'empty' } = {};
  const from = takesAvailableFrom(draft.status) ? draft.availableFrom : null;
  if (from !== null && !isAvailableFromDay(from, now)) errors.availableFrom = 'window';
  if (draft.travel === 'SELECTED_GOVERNORATES' && draft.governorates.length === 0) errors.governorates = 'empty';
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const body: Record<string, unknown> = {};
  if (knowsNewLists) {
    body.availabilityStatus = draft.status;
    if (from !== null) body.availableFrom = from;
    if (draft.travel !== null) {
      body.travelReadiness = draft.travel;
      body.travelGovernorates = draft.travel === 'SELECTED_GOVERNORATES' ? [...draft.governorates] : [];
    }
  } else {
    const legacy = legacyAvailability({ status: draft.status, availableFrom: from });
    if (legacy === null) return { ok: false, errors: {} };
    body.availabilityStatus = legacy.availabilityStatus;
    if (legacy.busyUntil !== undefined) body.busyUntil = legacy.busyUntil;
    if (draft.travel !== null) {
      const travel = legacyTravelReadiness(draft.travel);
      if (travel === null) return { ok: false, errors: {} };
      body.travelReadiness = travel;
    }
  }
  const parsed = UpdateTalentProfileInput.safeParse(body);
  return parsed.success ? { ok: true, patch: parsed.data } : { ok: false, errors: {} };
}
