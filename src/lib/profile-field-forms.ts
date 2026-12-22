import {
  BODY_MEASUREMENT_MAX_CM,
  BODY_MEASUREMENT_MIN_CM,
  INSEAM_CM_MAX,
  INSEAM_CM_MIN,
  isRecentBrandMonth,
  platformToday,
  PLAYING_AGE_MAX,
  PLAYING_AGE_MIN,
  RECENT_BRAND_NAME_MAX,
  RECENT_BRANDS_MAX,
  RECENT_BRANDS_WINDOW_MONTHS,
  SHOULDERS_CM_MAX,
  SHOULDERS_CM_MIN,
  TRAINING_MAX,
  TRAINING_TEXT_MAX,
  TRAINING_YEAR_MAX,
  TRAINING_YEAR_MIN,
  TrainingInput,
  UpdateTalentProfileInput,
  type RecentBrandInput,
  type RecentBrandView,
  type TrainingView,
} from '../shared/dto/talent';
import type { BrandCategory, ClothingSize } from '../shared/enums';
import { NOT_OPEN_TO_CHIPS, isNotOpenToChip, type NotOpenToChip } from '../shared/taxonomy/profile';

// =============================================================================
// The talent profile phase's field editors (M3), as pure form logic: what
// each editor starts from, what it checks, and the PATCH /talents/me body it
// sends. Every body is parsed by the shared UpdateTalentProfileInput (the
// refined update input) before it leaves, and follows delta 1 and 2:
//   - the playing age goes as a pair (both numbers or both null);
//   - lists are never null: [] clears training, and is the answer "none"
//     for recent brands and "not open to";
//   - a section is sent on every Save, changed or not: the write stamps
//     sectionsSavedAt, which readiness counts (delta 2, B4).
// Draft numbers are the text boxes' digits (numericInput); '' is empty.
// =============================================================================

/** A checked body, or what is wrong (per field). */
export type FormCheck<P, E> =
  | { readonly ok: true; readonly patch: P }
  | { readonly ok: false; readonly errors: E };

/** The update body, as the shared schema parses it. */
export type ProfilePatch = UpdateTalentProfileInput;

/** Parse a body with the shared update schema; null when it refuses it. */
function parsePatch(body: Record<string, unknown>): ProfilePatch | null {
  const parsed = UpdateTalentProfileInput.safeParse(body);
  return parsed.success ? parsed.data : null;
}

function wholeNumber(text: string): number | null {
  const trimmed = text.trim();
  return trimmed === '' ? null : Number.parseInt(trimmed, 10);
}

function inRange(value: number, min: number, max: number): boolean {
  return Number.isInteger(value) && value >= min && value <= max;
}

function numberText(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value);
}

// -----------------------------------------------------------------------------
// Playing age
// -----------------------------------------------------------------------------

export interface PlayingAgeDraft {
  readonly min: string;
  readonly max: string;
}

/** pair: only one of the two is filled · range: outside 13–99 · order: from > to. */
export type PlayingAgeError = 'pair' | 'range' | 'order';
export type PlayingAgeErrors = Partial<Record<keyof PlayingAgeDraft, PlayingAgeError>>;

export function playingAgeDraft(profile: {
  readonly playingAgeMin?: number | null;
  readonly playingAgeMax?: number | null;
}): PlayingAgeDraft {
  return { min: numberText(profile.playingAgeMin), max: numberText(profile.playingAgeMax) };
}

/** Both filled, or both empty (which erases the playing age). */
export function checkPlayingAge(draft: PlayingAgeDraft): FormCheck<ProfilePatch, PlayingAgeErrors> {
  const min = wholeNumber(draft.min);
  const max = wholeNumber(draft.max);
  const errors: { min?: PlayingAgeError; max?: PlayingAgeError } = {};
  if (min !== null && !inRange(min, PLAYING_AGE_MIN, PLAYING_AGE_MAX)) errors.min = 'range';
  if (max !== null && !inRange(max, PLAYING_AGE_MIN, PLAYING_AGE_MAX)) errors.max = 'range';
  if (min === null && max !== null) errors.min = 'pair';
  if (max === null && min !== null) errors.max = 'pair';
  if (errors.min === undefined && errors.max === undefined && min !== null && max !== null && min > max) {
    errors.min = 'order';
  }
  if (errors.min !== undefined || errors.max !== undefined) return { ok: false, errors };
  const patch = parsePatch({ playingAgeMin: min, playingAgeMax: max });
  return patch ? { ok: true, patch } : { ok: false, errors: { min: 'range' } };
}

// -----------------------------------------------------------------------------
// Measurements: chest, waist and hips; inseam, shoulders and top size (B3b)
// -----------------------------------------------------------------------------

export const MEASUREMENT_FIELDS = ['chestCm', 'waistCm', 'hipsCm', 'inseamCm', 'shouldersCm'] as const;
export type MeasurementField = (typeof MEASUREMENT_FIELDS)[number];

/** The fields a server before B3b does not store. */
const PROFILE_EXTRA_FIELDS: readonly MeasurementField[] = ['inseamCm', 'shouldersCm'];

/** The cm range of each box. */
export const MEASUREMENT_RANGES: Readonly<Record<MeasurementField, { readonly min: number; readonly max: number }>> = {
  chestCm: { min: BODY_MEASUREMENT_MIN_CM, max: BODY_MEASUREMENT_MAX_CM },
  waistCm: { min: BODY_MEASUREMENT_MIN_CM, max: BODY_MEASUREMENT_MAX_CM },
  hipsCm: { min: BODY_MEASUREMENT_MIN_CM, max: BODY_MEASUREMENT_MAX_CM },
  inseamCm: { min: INSEAM_CM_MIN, max: INSEAM_CM_MAX },
  shouldersCm: { min: SHOULDERS_CM_MIN, max: SHOULDERS_CM_MAX },
};

/** The boxes the editor shows: inseam and shoulders once the server stores them. */
export function measurementFields(knowsExtras: boolean): readonly MeasurementField[] {
  return knowsExtras ? MEASUREMENT_FIELDS : MEASUREMENT_FIELDS.filter((f) => !PROFILE_EXTRA_FIELDS.includes(f));
}

export type MeasurementsDraft = Readonly<Record<MeasurementField, string>> & {
  readonly topSize: ClothingSize | null;
};
/** A filled box outside its range. An empty one erases the value. */
export type MeasurementsErrors = Partial<Record<MeasurementField, 'range'>>;

export function measurementsDraft(
  profile: Partial<Readonly<Record<MeasurementField, number | null>>> & { readonly topSize?: ClothingSize | null },
): MeasurementsDraft {
  return {
    chestCm: numberText(profile.chestCm),
    waistCm: numberText(profile.waistCm),
    hipsCm: numberText(profile.hipsCm),
    inseamCm: numberText(profile.inseamCm),
    shouldersCm: numberText(profile.shouldersCm),
    topSize: profile.topSize ?? null,
  };
}

/**
 * Every shown box goes on each Save (empty erases); the top size too, once
 * the server stores it (null erases).
 */
export function checkMeasurements(
  draft: MeasurementsDraft,
  knowsExtras = false,
): FormCheck<ProfilePatch, MeasurementsErrors> {
  const errors: { -readonly [K in MeasurementField]?: 'range' } = {};
  const body: Record<string, unknown> = {};
  for (const field of measurementFields(knowsExtras)) {
    const cm = wholeNumber(draft[field]);
    const { min, max } = MEASUREMENT_RANGES[field];
    if (cm !== null && !inRange(cm, min, max)) errors[field] = 'range';
    body[field] = cm;
  }
  if (knowsExtras) body.topSize = draft.topSize;
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const patch = parsePatch(body);
  return patch ? { ok: true, patch } : { ok: false, errors: { chestCm: 'range' } };
}

// -----------------------------------------------------------------------------
// Not open to
// -----------------------------------------------------------------------------

/**
 * What the profile holds: the chips this build knows in chip order, then any
 * value from a newer server as sent. Unknown values are never shown as chips
 * and never dropped: Save sends them back untouched (like work types).
 */
export function notOpenToDraft(values: readonly string[] | undefined): string[] {
  const held = values ?? [];
  return [...NOT_OPEN_TO_CHIPS.filter((chip) => held.includes(chip)), ...held.filter((value) => !isNotOpenToChip(value))];
}

export function toggleNotOpenTo(picked: readonly string[], chip: NotOpenToChip): string[] {
  return notOpenToDraft(picked.includes(chip) ? picked.filter((value) => value !== chip) : [...picked, chip]);
}

/**
 * [] is the answer "open to all of it"; it still stamps the section. The
 * known chips are checked by the shared schema; the full list is sent.
 */
export function notOpenToPatch(picked: readonly string[]): ProfilePatch | null {
  const patch = parsePatch({ notOpenTo: picked.filter(isNotOpenToChip) });
  return patch ? { ...patch, notOpenTo: [...picked] as NotOpenToChip[] } : null;
}

// -----------------------------------------------------------------------------
// Training
// -----------------------------------------------------------------------------

export interface TrainingDraft {
  readonly title: string;
  readonly place: string;
  readonly year: string;
}

/** required: no title · tooLong: past 80 characters · year: outside 1950–2100. */
export type TrainingError = 'required' | 'tooLong' | 'year';
export type TrainingErrors = Partial<Record<keyof TrainingDraft, TrainingError>>;

export const EMPTY_TRAINING_DRAFT: TrainingDraft = { title: '', place: '', year: '' };

/** The profile's entries as the write sends them (empty parts absent). */
export function trainingEntries(views: readonly TrainingView[] | undefined): TrainingInput[] {
  return (views ?? []).map((view) => ({
    title: view.title,
    ...(view.place !== null ? { place: view.place } : {}),
    ...(view.year !== null ? { year: view.year } : {}),
  }));
}

export function trainingDraftOf(entry: TrainingInput): TrainingDraft {
  return { title: entry.title, place: entry.place ?? '', year: numberText(entry.year) };
}

export function checkTrainingEntry(draft: TrainingDraft): FormCheck<TrainingInput, TrainingErrors> {
  const errors: { -readonly [K in keyof TrainingDraft]?: TrainingError } = {};
  const title = draft.title.trim();
  const place = draft.place.trim();
  const year = wholeNumber(draft.year);
  if (title === '') errors.title = 'required';
  else if (title.length > TRAINING_TEXT_MAX) errors.title = 'tooLong';
  if (place.length > TRAINING_TEXT_MAX) errors.place = 'tooLong';
  if (year !== null && !inRange(year, TRAINING_YEAR_MIN, TRAINING_YEAR_MAX)) errors.year = 'year';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  const parsed = TrainingInput.safeParse({
    title,
    ...(place !== '' ? { place } : {}),
    ...(year !== null ? { year } : {}),
  });
  return parsed.success ? { ok: true, patch: parsed.data } : { ok: false, errors: { title: 'required' } };
}

export function canAddTraining(entries: readonly unknown[]): boolean {
  return entries.length < TRAINING_MAX;
}

/** The whole list replaces the stored one; [] clears it (never null). */
export function trainingPatch(entries: readonly TrainingInput[]): ProfilePatch | null {
  return parsePatch({ training: [...entries] });
}

// -----------------------------------------------------------------------------
// Recent brands
// -----------------------------------------------------------------------------

export interface RecentBrandDraft {
  readonly category: BrandCategory | null;
  /** `YYYY-MM`. */
  readonly month: string | null;
  readonly brand: string;
  readonly showBrand: boolean;
}

/** required: no category / month · tooLong: a brand past 60 characters. */
export type RecentBrandError = 'required' | 'tooLong';
export type RecentBrandErrors = Partial<Record<'category' | 'month' | 'brand', RecentBrandError>>;

export const EMPTY_RECENT_BRAND_DRAFT: RecentBrandDraft = { category: null, month: null, brand: '', showBrand: false };

/**
 * The months a brand entry may name, newest first: this Cairo month and the
 * 12 before it (the shared window, RECENT_BRANDS_WINDOW_MONTHS).
 */
export function recentBrandMonths(now: Date = new Date()): string[] {
  const [year, month] = platformToday(now).slice(0, 7).split('-').map(Number);
  return Array.from({ length: RECENT_BRANDS_WINDOW_MONTHS + 1 }, (_, back) => {
    const date = new Date(Date.UTC(year, month - 1 - back, 1));
    return date.toISOString().slice(0, 7);
  });
}

/**
 * The profile's entries as the write sends them. Only the last 12 months:
 * the server reads and keeps no older ones (delta 2), so one the list held
 * across a month boundary is left out instead of sent to be dropped.
 */
export function recentBrandEntries(
  views: readonly RecentBrandView[] | undefined,
  now: Date = new Date(),
): RecentBrandInput[] {
  return (views ?? [])
    .filter((view) => isRecentBrandMonth(view.month, now))
    .map((view) => ({
      category: view.category,
      month: view.month,
      ...(view.brand !== null ? { brand: view.brand } : {}),
      ...(view.brand !== null && view.showBrand === true ? { showBrand: true } : {}),
    }));
}

export function recentBrandDraftOf(entry: RecentBrandInput): RecentBrandDraft {
  return {
    category: entry.category,
    month: entry.month,
    brand: entry.brand ?? '',
    showBrand: entry.showBrand === true,
  };
}

/** A brand name is shown to producers only when there is one and the talent says so. */
export function checkRecentBrandEntry(draft: RecentBrandDraft): FormCheck<RecentBrandInput, RecentBrandErrors> {
  const errors: { category?: RecentBrandError; month?: RecentBrandError; brand?: RecentBrandError } = {};
  const brand = draft.brand.trim();
  if (draft.category === null) errors.category = 'required';
  if (draft.month === null) errors.month = 'required';
  if (brand.length > RECENT_BRAND_NAME_MAX) errors.brand = 'tooLong';
  if (draft.category === null || draft.month === null || errors.brand !== undefined) return { ok: false, errors };
  return {
    ok: true,
    patch: {
      category: draft.category,
      month: draft.month,
      ...(brand !== '' ? { brand } : {}),
      ...(brand !== '' && draft.showBrand ? { showBrand: true } : {}),
    },
  };
}

export function canAddRecentBrand(entries: readonly unknown[]): boolean {
  return entries.length < RECENT_BRANDS_MAX;
}

/**
 * Newest month first, then the list replaces the stored one; [] is the
 * answer "none". Entries that fell out of the window since they were read
 * are left out (the server drops them too).
 */
export function recentBrandsPatch(entries: readonly RecentBrandInput[], now: Date = new Date()): ProfilePatch | null {
  const kept = entries
    .filter((entry) => isRecentBrandMonth(entry.month, now))
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => b.entry.month.localeCompare(a.entry.month) || a.index - b.index)
    .map(({ entry }) => entry);
  return parsePatch({ recentBrands: kept });
}

// -----------------------------------------------------------------------------
// Entry lists (training, recent brands)
// -----------------------------------------------------------------------------

/** Whether an open entry form holds input that Save or Cancel would lose. */
export function entryFormEdited<T>(draft: T, start: T): boolean {
  return JSON.stringify(draft) !== JSON.stringify(start);
}

/**
 * The open entry form's row after row `removed` is taken out of the list:
 * 'closed' when it was that row, one lower when it sat below it. A new entry
 * (null) is not in the list.
 */
export function entryIndexAfterRemove(index: number | null, removed: number): number | null | 'closed' {
  if (index === null) return null;
  if (index === removed) return 'closed';
  return index > removed ? index - 1 : index;
}
