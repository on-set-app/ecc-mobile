import { UpdateTalentProfileInput, type TalentPublicView } from '../shared/dto/talent';
import {
  ActingGenreValues,
  ContentTypeValues,
  CreditBillingValues,
  ExperienceLevelValues,
  FacialHairValues,
  IndustryValues,
  ModelingPreferenceValues,
  RolePreferenceValues,
  TalentSpecializationValues,
  WorkScheduleValues,
  type ActingGenre,
  type ContentType,
  type ExperienceLevel,
  type FacialHair,
  type Industry,
  type ModelingPreference,
  type RolePreference,
  type TalentSpecialization,
  type WorkSchedule,
} from '../shared/enums';
import { isCountryCode } from '../shared/taxonomy/countries';

// =============================================================================
// The design profile fields (UX phase B9): nationality, facial hair, remote
// work, schedule, the experience level per field, specializations, genres,
// role preferences, modeling preferences, on-camera speaking, industries and
// content types. Pure: what the app offers, how it names each value, what
// the editors start from, and the PATCH body they send.
//
// Compatibility (the backend contract):
//   - every key is optional; a server before B9 sends none of them, and the
//     app reads an absent key as "not said";
//   - a write sends ONLY the keys the talent changed: an older server may
//     refuse a key it does not know, and an absent key leaves the stored
//     value as it is;
//   - null erases a single value; a list is sent whole and replaces the
//     stored one ([] clears it);
//   - a value this build does not know (a newer server) is never shown and
//     never written back.
// =============================================================================

/** The value lists, as the labels name them: `profileFields.values.<list>.<VALUE>`. */
export const DESIGN_VALUE_LISTS = {
  facialHair: FacialHairValues,
  workSchedule: WorkScheduleValues,
  experienceLevel: ExperienceLevelValues,
  specialization: TalentSpecializationValues,
  actingGenre: ActingGenreValues,
  rolePreference: RolePreferenceValues,
  modelingPreference: ModelingPreferenceValues,
  industry: IndustryValues,
  contentType: ContentTypeValues,
  creditBilling: CreditBillingValues,
} as const;

export type DesignValueList = keyof typeof DESIGN_VALUE_LISTS;

/** The i18n key of a value's label. */
export function designValueLabelKey(list: DesignValueList, value: string): string {
  return `profileFields.values.${list}.${value}`;
}

/** Whether `value` is on `list` (a newer server's value is not). */
export function isDesignValue<L extends DesignValueList>(
  list: L,
  value: unknown,
): value is (typeof DESIGN_VALUE_LISTS)[L][number] {
  return typeof value === 'string' && (DESIGN_VALUE_LISTS[list] as readonly string[]).includes(value);
}

/** The actor specializations (the Acting tab). */
export const ACTOR_SPECIALIZATIONS = ['FILM_TV', 'THEATRE', 'COMEDY'] as const satisfies readonly TalentSpecialization[];

/** The commercial specializations: the design's "Commercial skills". */
export const COMMERCIAL_SPECIALIZATIONS = [
  'COMMERCIAL_ACTING',
  'PRODUCT_DEMO',
  'TESTIMONIAL',
  'PRESENTING',
] as const satisfies readonly TalentSpecialization[];

/**
 * Whether the server knows the design fields: a B9 server always sends the
 * lists ([] by default) on the profile views. The editors are offered only
 * then, so an older server is never sent a key it would refuse.
 */
export function knowsDesignFields(view: { readonly specializations?: readonly string[] }): boolean {
  return Array.isArray(view.specializations);
}

// -----------------------------------------------------------------------------
// Draft and PATCH body
// -----------------------------------------------------------------------------

export interface DesignFieldsDraft {
  readonly nationality: string | null;
  readonly facialHair: FacialHair | null;
  readonly remoteWork: boolean | null;
  readonly workSchedule: WorkSchedule | null;
  readonly actingExperience: ExperienceLevel | null;
  readonly commercialExperience: ExperienceLevel | null;
  readonly modelingExperience: ExperienceLevel | null;
  readonly specializations: readonly TalentSpecialization[];
  readonly actingGenres: readonly ActingGenre[];
  readonly rolePreferences: readonly RolePreference[];
  readonly modelingPreferences: readonly ModelingPreference[];
  readonly onCameraSpeaking: boolean | null;
  readonly preferredIndustries: readonly Industry[];
  readonly contentTypes: readonly ContentType[];
}

export type DesignField = keyof DesignFieldsDraft;

/** Every design field, in the editors' order. */
export const DESIGN_FIELDS = [
  'nationality',
  'facialHair',
  'remoteWork',
  'workSchedule',
  'specializations',
  'actingExperience',
  'actingGenres',
  'rolePreferences',
  'commercialExperience',
  'onCameraSpeaking',
  'preferredIndustries',
  'modelingExperience',
  'modelingPreferences',
  'contentTypes',
] as const satisfies readonly DesignField[];

const LIST_FIELDS: ReadonlySet<DesignField> = new Set<DesignField>([
  'specializations',
  'actingGenres',
  'rolePreferences',
  'modelingPreferences',
  'preferredIndustries',
  'contentTypes',
]);

type DesignView = Partial<Pick<TalentPublicView, DesignField>>;

function known<L extends DesignValueList>(list: L, value: unknown): (typeof DESIGN_VALUE_LISTS)[L][number] | null {
  return isDesignValue(list, value) ? value : null;
}

function knownList<L extends DesignValueList>(
  list: L,
  values: readonly unknown[] | null | undefined,
): (typeof DESIGN_VALUE_LISTS)[L][number][] {
  const out: (typeof DESIGN_VALUE_LISTS)[L][number][] = [];
  for (const value of values ?? []) {
    if (isDesignValue(list, value) && !out.includes(value)) out.push(value);
  }
  return out;
}

function bool(value: boolean | null | undefined): boolean | null {
  return typeof value === 'boolean' ? value : null;
}

/** The stored nationality as a known code (upper case), or null. */
export function nationalityOf(view: Pick<DesignView, 'nationality'>): string | null {
  const code = typeof view.nationality === 'string' ? view.nationality.trim().toUpperCase() : '';
  return isCountryCode(code) ? code : null;
}

/** What the editors start from: an absent key (an older server) reads as "not said". */
export function designFieldsDraft(view: DesignView): DesignFieldsDraft {
  return {
    nationality: nationalityOf(view),
    facialHair: known('facialHair', view.facialHair),
    remoteWork: bool(view.remoteWork),
    workSchedule: known('workSchedule', view.workSchedule),
    actingExperience: known('experienceLevel', view.actingExperience),
    commercialExperience: known('experienceLevel', view.commercialExperience),
    modelingExperience: known('experienceLevel', view.modelingExperience),
    specializations: knownList('specialization', view.specializations),
    actingGenres: knownList('actingGenre', view.actingGenres),
    rolePreferences: knownList('rolePreference', view.rolePreferences),
    modelingPreferences: knownList('modelingPreference', view.modelingPreferences),
    onCameraSpeaking: bool(view.onCameraSpeaking),
    preferredIndustries: knownList('industry', view.preferredIndustries),
    contentTypes: knownList('contentType', view.contentTypes),
  };
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const set = new Set(a);
  return b.every((value) => set.has(value));
}

/** The fields whose answer differs from where the editor started (a list's order does not count). */
export function changedDesignFields(draft: DesignFieldsDraft, initial: DesignFieldsDraft): DesignField[] {
  return DESIGN_FIELDS.filter((field) => {
    const now = draft[field];
    const before = initial[field];
    if (LIST_FIELDS.has(field)) return !sameList(now as readonly string[], before as readonly string[]);
    return now !== before;
  });
}

export type DesignPatchResult =
  /** Nothing changed: nothing to send. */
  | { readonly status: 'unchanged' }
  | { readonly status: 'ok'; readonly patch: UpdateTalentProfileInput }
  /** The shared schema refused the body (should not happen from the pickers). */
  | { readonly status: 'invalid' };

/**
 * The PATCH /talents/me body: the changed keys only. A single answer
 * cleared goes as null (erase); a list goes whole (replace; [] clears).
 * Parsed by the shared update schema before it leaves.
 */
export function designFieldsPatch(draft: DesignFieldsDraft, initial: DesignFieldsDraft): DesignPatchResult {
  const changed = changedDesignFields(draft, initial);
  if (changed.length === 0) return { status: 'unchanged' };
  const body: Record<string, unknown> = {};
  for (const field of changed) {
    const value = draft[field];
    body[field] = LIST_FIELDS.has(field) ? [...(value as readonly string[])] : value;
  }
  const parsed = UpdateTalentProfileInput.safeParse(body);
  return parsed.success ? { status: 'ok', patch: parsed.data } : { status: 'invalid' };
}

/** Pick or unpick one value of a list (the chip toggles). */
export function toggleValue<T extends string>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

/** A single answer: picking the chosen one again clears it. */
export function pickOrClear<T>(current: T | null, value: T): T | null {
  return current === value ? null : value;
}

// -----------------------------------------------------------------------------
// The three editors under Settings › Profile / account
// -----------------------------------------------------------------------------

export const DesignEditorGroups = {
  /** Nationality and facial hair (Appearance). */
  Look: 'look',
  /** Remote work and schedule (Availability & travel). */
  Work: 'work',
  /** Experience levels, specializations and preferences, per profile tab. */
  Specialties: 'specialties',
} as const;

export type DesignEditorGroup = (typeof DesignEditorGroups)[keyof typeof DesignEditorGroups];

/** The fields each editor writes; it sends only the changed ones among them. */
export const DESIGN_EDITOR_FIELDS: Readonly<Record<DesignEditorGroup, readonly DesignField[]>> = {
  look: ['nationality', 'facialHair'],
  work: ['remoteWork', 'workSchedule'],
  specialties: [
    'specializations',
    'actingExperience',
    'actingGenres',
    'rolePreferences',
    'commercialExperience',
    'onCameraSpeaking',
    'preferredIndustries',
    'modelingExperience',
    'modelingPreferences',
    'contentTypes',
  ],
};
