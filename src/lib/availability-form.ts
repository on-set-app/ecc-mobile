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
//     other answers send an empty list. A governorate key this build does not
//     know is kept and sent back as it came.
//   - Only what the talent changed is sent: an unknown stored status stays
//     unset (null) until one is picked, and an old travel value (INTERNATIONAL)
//     is not rewritten unless the talent picks another answer. A server
//     without the profile phase never gets a status.
//   - A server before B3a gets the old values (legacyAvailability,
//     legacyTravelReadiness) and no travelGovernorates; the editor does not
//     offer LIMITED or SELECTED_GOVERNORATES to it (offeredValues).
// =============================================================================

export interface AvailabilityDraft {
  /** Null when the stored status is absent or unknown and none is picked yet. */
  readonly status: AvailabilityStatus | null;
  /** `YYYY-MM-DD`, or null for "until I change it". Kept while OPEN is picked, sent only without it. */
  readonly availableFrom: string | null;
  readonly travel: TravelReadiness | null;
  /** The chosen governorates, in the governorate list's order; keys this build does not know last. */
  readonly governorates: readonly string[];
}

/** availableFrom: outside tomorrow…366 days · governorates: none chosen for SELECTED_GOVERNORATES. */
export type AvailabilityErrors = Partial<{ availableFrom: 'window'; governorates: 'empty' }>;

type AvailabilitySource = Pick<
  TalentPublicView,
  'availabilityStatus' | 'availableFrom' | 'busyUntil' | 'travelReadiness' | 'travelGovernorates'
>;

const GOVERNORATE_ORDER: readonly string[] = EgyptGovernorates;

function isKnownGovernorate(value: string): boolean {
  return GOVERNORATE_ORDER.includes(value);
}

/** Known governorates in the list's order, then any others as they came. */
function inGovernorateOrder(values: Iterable<string>): string[] {
  const set = new Set(values);
  const unknown = [...set].filter((g) => !isKnownGovernorate(g));
  return [...GOVERNORATE_ORDER.filter((g) => set.has(g)), ...unknown];
}

export function availabilityDraft(profile: AvailabilitySource, now: Date = new Date()): AvailabilityDraft {
  const availability = effectiveAvailability(profile, platformToday(now));
  const travel = coerceTravelReadiness(profile.travelReadiness);
  return {
    status: availability?.status ?? null,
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

/** What the server behind the editor knows. */
export interface AvailabilityServer {
  /** The B3a lists (knowsValueLists); otherwise the old values go. */
  readonly knowsNewLists: boolean;
  /** The profile phase's work status (knowsProfilePhase); otherwise no status goes. */
  readonly knowsStatus: boolean;
}

function dayOf(draft: AvailabilityDraft): string | null {
  return draft.status !== null && takesAvailableFrom(draft.status) ? draft.availableFrom : null;
}

function statusChanged(draft: AvailabilityDraft, initial: AvailabilityDraft): boolean {
  return draft.status !== initial.status || dayOf(draft) !== dayOf(initial);
}

function governoratesOf(draft: AvailabilityDraft): readonly string[] {
  return draft.travel === 'SELECTED_GOVERNORATES' ? draft.governorates : [];
}

function travelChanged(draft: AvailabilityDraft, initial: AvailabilityDraft): boolean {
  if (draft.travel !== initial.travel) return true;
  const next = governoratesOf(draft);
  const before = governoratesOf(initial);
  return next.length !== before.length || next.some((g, i) => g !== before[i]);
}

/**
 * The PATCH /talents/me body: only the parts that differ from `initial`
 * (the draft the editor opened with). A choice the server has no value for
 * refuses (the editor never offers it).
 */
export function checkAvailability(
  draft: AvailabilityDraft,
  initial: AvailabilityDraft,
  server: AvailabilityServer,
  now: Date = new Date(),
): { readonly ok: true; readonly patch: UpdateTalentProfileInput } | { readonly ok: false; readonly errors: AvailabilityErrors } {
  const sendStatus = server.knowsStatus && draft.status !== null && statusChanged(draft, initial);
  const sendTravel = draft.travel !== null && travelChanged(draft, initial);
  const from = dayOf(draft);

  const errors: { availableFrom?: 'window'; governorates?: 'empty' } = {};
  if (sendStatus && from !== null && !isAvailableFromDay(from, now)) errors.availableFrom = 'window';
  if (sendTravel && draft.travel === 'SELECTED_GOVERNORATES' && draft.governorates.length === 0) {
    errors.governorates = 'empty';
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const body: Record<string, unknown> = {};
  if (sendStatus && draft.status !== null) {
    if (server.knowsNewLists) {
      body.availabilityStatus = draft.status;
      if (from !== null) body.availableFrom = from;
    } else {
      const legacy = legacyAvailability({ status: draft.status, availableFrom: from });
      if (legacy === null) return { ok: false, errors: {} };
      body.availabilityStatus = legacy.availabilityStatus;
      if (legacy.busyUntil !== undefined) body.busyUntil = legacy.busyUntil;
    }
  }
  if (sendTravel && draft.travel !== null) {
    if (server.knowsNewLists) {
      body.travelReadiness = draft.travel;
    } else {
      const travel = legacyTravelReadiness(draft.travel);
      if (travel === null) return { ok: false, errors: {} };
      body.travelReadiness = travel;
    }
  }
  const parsed = UpdateTalentProfileInput.safeParse(body);
  if (!parsed.success) return { ok: false, errors: {} };
  if (!sendTravel || !server.knowsNewLists) return { ok: true, patch: parsed.data };
  // The governorates join after the schema, which only knows this build's
  // keys: a key a newer server sent goes back as it came. The "at least one"
  // rule is checked above.
  const governorates = [...governoratesOf(draft)] as NonNullable<UpdateTalentProfileInput['travelGovernorates']>;
  return { ok: true, patch: { ...parsed.data, travelGovernorates: governorates } };
}
