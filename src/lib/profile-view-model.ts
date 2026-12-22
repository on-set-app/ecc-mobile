import { SHOT_TYPE_LIMITS, type MediaAssetView } from '../shared/dto/media';
import {
  isRecentBrandMonth,
  platformToday,
  type RecentBrandView,
  type TabReadyMap,
  type TalentPublicView,
} from '../shared/dto/talent';
import {
  ANY_MODELING_CATEGORY,
  AvailabilityStatuses,
  MODELING_TALENT_CATEGORIES,
  type ActingGenre,
  type AvailabilityStatus,
  type ContentType,
  type ExperienceLevel,
  type FacialHair,
  type GenderIdentity,
  type Industry,
  type ModelingPreference,
  type RolePreference,
  type TalentSpecialization,
  type WorkSchedule,
  type ShotType,
  type TalentCategory,
  type TravelReadiness,
} from '../shared/enums';
import {
  coerceTravelReadiness,
  effectiveAvailability,
  viewGenderIdentity,
  type EffectiveAvailability,
} from '../shared/enums/value-mapping';
import {
  ACTOR_SPECIALIZATIONS,
  COMMERCIAL_SPECIALIZATIONS,
  designFieldsDraft,
  nationalityOf,
} from './design-fields';
import {
  freshnessState,
  isTypedPhotoSlot,
  oldestTypedSlotAgeMonths,
  type TypedPhotoSlot,
} from './freshness';
import { LOCATION_PRECISION } from './profile-visibility';
import { modelKinds, ProfileTabs, type ProfileScreenTab } from './profile-tabs';
import { displayTalentCategories } from './talent-types';

// =============================================================================
// Talent profile view model (talent profile phase, M2) — what the profile
// screen shows, decided here so it is tested once for both modes. Pure: no
// React, no i18n. The screen turns the descriptors into words.
// -----------------------------------------------------------------------------
// Modes:
//   owner     — the talent's own Profile tab.
//   producer  — a producer viewing the talent.
//   preview   — the talent's "Producer preview": the producer layout with
//               no actions, over what a producer would be sent.
//
// Every mode shows the same book: only what is filled in. There are no
// empty prompts and no edit links on the profile; the talent edits from
// Settings (owner decision, 2026-12). A row whose data the server does not
// send is not drawn, and a block with no rows is not drawn either.
//
// The input is the TalentPublicView as the DTO parses it, including the
// talent profile phase's fields (backend contract draft 1). Those are
// optional: a server before the phase sends none of them.
// =============================================================================

export const ProfileModes = {
  Owner: 'owner',
  Producer: 'producer',
  Preview: 'preview',
} as const;

export type ProfileMode = (typeof ProfileModes)[keyof typeof ProfileModes];

/** True for the producer layout (a producer, or the owner's preview of it). */
export function isProducerLayout(mode: ProfileMode): boolean {
  return mode !== ProfileModes.Owner;
}

/** What the profile screen reads from today's profile. */
export type ProfileViewInput = Pick<
  TalentPublicView,
  | 'categories'
  | 'bio'
  | 'skills'
  | 'skillsDetailed'
  | 'languages'
  | 'dialects'
  | 'heightCm'
  | 'weightKg'
  | 'age'
  | 'hideAge'
  | 'ageAlwaysHidden'
  | 'ratingAvg'
  | 'ratingCount'
  | 'media'
  | 'primaryPhotoUrl'
  | 'socialLinks'
  | 'externalCredits'
  | 'lookChanges'
  | 'clothingSize'
  | 'shoeSizeEu'
  | 'hairColor'
  | 'hairTexture'
  | 'eyeColor'
  | 'skinTone'
  | 'travelReadiness'
  | 'openToTravel'
  | 'hasPassport'
  | 'playingAgeMin'
  | 'playingAgeMax'
  | 'training'
  | 'recentBrands'
  | 'notOpenTo'
  | 'chestCm'
  | 'waistCm'
  | 'hipsCm'
  | 'availabilityStatus'
  | 'busyUntil'
  | 'availableFrom'
  | 'travelGovernorates'
  | 'build'
  | 'inseamCm'
  | 'shouldersCm'
  | 'topSize'
  | 'voiceSample'
  // UX phase B9 (design profile fields): all optional, none from an older server.
  | 'nationality'
  | 'facialHair'
  | 'remoteWork'
  | 'workSchedule'
  | 'actingExperience'
  | 'commercialExperience'
  | 'modelingExperience'
  | 'specializations'
  | 'actingGenres'
  | 'rolePreferences'
  | 'modelingPreferences'
  | 'onCameraSpeaking'
  | 'preferredIndustries'
  | 'contentTypes'
> & {
  /** ON-SET credits (completed bookings), when the screen has them. */
  readonly onSetCreditCount?: number;
};

// -----------------------------------------------------------------------------
// Privacy
// -----------------------------------------------------------------------------

/**
 * Never shown to a producer (decision 2, contract B2). The backend leaves
 * the keys out of producer-facing payloads; the producer layout never
 * renders them, and the producer screens drop them on arrival too, in case
 * an older server still sends them.
 */
export const PRODUCER_HIDDEN_FIELDS = [
  'bloodType',
  'maritalStatus',
  'educationLevel',
  'allergies',
] as const satisfies readonly (keyof TalentPublicView)[];

/** A copy without the fields a producer must not see (the keys go, as B2 sends it). */
export function withoutProducerHiddenFields<T extends TalentPublicView>(profile: T): T {
  const copy = { ...profile };
  for (const field of PRODUCER_HIDDEN_FIELDS) delete copy[field];
  return copy;
}

/**
 * Recent brands as anyone but the owner is sent them (B1): the last 12
 * months only, the brand name only where the talent chose to show it, and
 * no `showBrand`.
 */
export function recentBrandsAsProducerSees(
  entries: readonly RecentBrandView[],
  now: Date = new Date(),
): RecentBrandView[] {
  return entries
    .filter((entry) => isRecentBrandMonth(entry.month, now))
    .map((entry) => ({
      category: entry.category,
      month: entry.month,
      brand: entry.showBrand === true ? entry.brand : null,
    }));
}

/** B4: the owner's checklist as the producer's ready-per-tab flags. */
function tabReadyOf(readiness: TalentPublicView['readiness']): TabReadyMap | undefined {
  if (readiness === undefined) return undefined;
  return Object.fromEntries(readiness.map((entry) => [entry.tab, entry.ready]));
}

/**
 * Who reads a profile, for the fields the server sends only to some
 * (UX phase B9): `casting` is the owner, producers and admins (and the
 * owner's producer preview); `public` is everyone else — another talent, a
 * share link. Nationality goes to casting only: the server sends null to the
 * public, and the app never shows it there either.
 */
export type ProfileAudience = 'casting' | 'public';

/** The profile as `audience` may see it: no nationality for the public. */
export function asAudienceSees<T extends Pick<TalentPublicView, 'nationality'>>(profile: T, audience: ProfileAudience): T {
  if (audience === 'casting' || profile.nationality === undefined) return profile;
  return { ...profile, nationality: null };
}

/** The owner's own age switches (from /talents/me), for the preview. */
export type OwnAgePrivacy = Pick<TalentPublicView, 'hideAge' | 'ageAlwaysHidden'>;

/**
 * The owner's profile as a producer would be sent it, for "Preview profile":
 * no private fields, no age when the talent hides it (or is a minor), and
 * the governorate only when the talent chose that. Owner-only settings go.
 * `own` carries the age switches from the owner's own profile: the public
 * read may not send them, and the preview must not show an age they hide.
 * Profile phase: recent brands as a producer gets them, the checklist
 * reduced to ready-per-tab, no "saved" or "shareable" (viewer state). Chest / waist / hips stay: the
 * producers who can open a profile are verified, and B1 shows them those.
 */
export function asProducerSees<T extends TalentPublicView>(
  profile: T,
  own?: OwnAgePrivacy,
  now: Date = new Date(),
): T {
  const hideAge = own?.hideAge ?? profile.hideAge;
  const ageAlwaysHidden = own?.ageAlwaysHidden ?? profile.ageAlwaysHidden;
  const ageHidden = hideAge === true || ageAlwaysHidden === true;
  const governorateOnly = profile.locationPrecision === LOCATION_PRECISION.GOVERNORATE;
  return {
    ...withoutProducerHiddenFields(profile),
    age: ageHidden ? null : profile.age,
    ageBucket: ageHidden ? null : profile.ageBucket,
    city: governorateOnly ? null : profile.city,
    gender: undefined,
    blockedProducerIds: undefined,
    visibility: undefined,
    pendingPrompts: undefined,
    recentBrands:
      profile.recentBrands !== undefined ? recentBrandsAsProducerSees(profile.recentBrands, now) : undefined,
    readiness: undefined,
    sectionsSavedAt: undefined,
    tabReady: profile.tabReady ?? tabReadyOf(profile.readiness),
    saved: undefined,
    shareable: undefined,
  };
}

/**
 * Whether the server knows the talent profile phase: it then always sends
 * the work status (OPEN by default). Before it, the owner gets no empty
 * states for the phase's sections and the digitals grid keeps one photo.
 */
export function knowsProfilePhase(input: Pick<ProfileViewInput, 'availabilityStatus'>): boolean {
  return input.availabilityStatus !== undefined;
}

// -----------------------------------------------------------------------------
// Identity line
// -----------------------------------------------------------------------------

/**
 * The age shown beside the name, or null. Hidden when the talent hides it or
 * is a minor (the server already sends null to producers then; the owner's
 * own view carries the switches).
 */
export function shownAge(
  input: Pick<ProfileViewInput, 'age' | 'hideAge' | 'ageAlwaysHidden'>,
): number | null {
  if (input.hideAge === true || input.ageAlwaysHidden === true) return null;
  return input.age;
}

/**
 * The types under the name, in the talent's order ("Actor · Commercial
 * Talent · Model"), folded to the design's 5 (displayTalentCategories), so
 * Fashion and Beauty read as one Model and EXTRA as Actor. With the nine,
 * MODEL ("any modeling type") drops out once a specific model kind is
 * there, so the line never says modeling twice.
 */
export function typeLineCategories(stored: readonly TalentCategory[]): TalentCategory[] {
  const categories = displayTalentCategories(stored);
  const hasKind = categories.some((c) =>
    (MODELING_TALENT_CATEGORIES as readonly TalentCategory[]).includes(c),
  );
  const out: TalentCategory[] = [];
  for (const category of categories) {
    if (hasKind && category === ANY_MODELING_CATEGORY) continue;
    if (!out.includes(category)) out.push(category);
  }
  return out;
}

export const TYPE_LINE_SEPARATOR = ' · ';

export function typeLine(
  categories: readonly TalentCategory[],
  label: (category: TalentCategory) => string,
): string {
  return typeLineCategories(categories).map(label).join(TYPE_LINE_SEPARATOR);
}

// -----------------------------------------------------------------------------
// Stats card
// -----------------------------------------------------------------------------

export type StatCell =
  | { readonly kind: 'height'; readonly cm: number }
  | { readonly kind: 'playingAge'; readonly min: number; readonly max: number }
  | { readonly kind: 'age'; readonly years: number }
  | { readonly kind: 'rating'; readonly average: number; readonly count: number };

export interface PlayingAgeRange {
  readonly min: number;
  readonly max: number;
}

/** The ages the talent can play, when both ends are set; else null. */
export function playingAgeRange(
  input: Pick<ProfileViewInput, 'playingAgeMin' | 'playingAgeMax'>,
): PlayingAgeRange | null {
  const { playingAgeMin: min, playingAgeMax: max } = input;
  if (typeof min !== 'number' || typeof max !== 'number') return null;
  return { min, max };
}

/**
 * Height · Playing age ("22–30", every audience) or else the Age (when
 * shown) · Rating with its review count (only once there is a review). Up
 * to three cells, or none.
 */
export function statCells(input: ProfileViewInput): StatCell[] {
  const cells: StatCell[] = [];
  if (input.heightCm !== null) cells.push({ kind: 'height', cm: input.heightCm });
  const playing = playingAgeRange(input);
  const age = shownAge(input);
  if (playing !== null) cells.push({ kind: 'playingAge', min: playing.min, max: playing.max });
  else if (age !== null) cells.push({ kind: 'age', years: age });
  if (input.ratingCount > 0 && input.ratingAvg !== null) {
    cells.push({ kind: 'rating', average: input.ratingAvg, count: input.ratingCount });
  }
  return cells;
}

// -----------------------------------------------------------------------------
// Hero photos
// -----------------------------------------------------------------------------

export interface HeroPhoto {
  readonly id: string;
  readonly url: string;
  readonly shotType: MediaAssetView['shotType'];
  readonly capturedAt: string | null;
  /** Index in `media`, for the full-screen viewer; null for the bare cover. */
  readonly mediaIndex: number | null;
}

/**
 * Shot types with their own grid on a work-type tab: digitals on Modeling,
 * natural photos on Commercial. A tab shows whenever it has something, so
 * these always have a home there.
 */
const TAB_GRID_SHOTS: readonly ShotType[] = ['DIGITALS', 'NATURAL'];

function photosOfShot(input: Pick<ProfileViewInput, 'media'>, shotType: ShotType): HeroPhoto[] {
  return input.media
    .map((m, index) => ({ m, index }))
    .filter(({ m }) => m.kind === 'IMAGE' && m.shotType === shotType)
    .map(({ m, index }) => ({
      id: m.id,
      url: m.url,
      shotType: m.shotType,
      capturedAt: m.capturedAt,
      mediaIndex: index,
    }));
}

/** Id of the cover when it is not one of the gallery's photos. */
export const COVER_ONLY_PHOTO_ID = 'cover';

/**
 * The hero pager's photos: the cover first (always, whatever its slot), then
 * the gallery's other photos in the talent's order. Digitals and natural
 * photos have their own grids on the Modeling and Commercial tabs, so they
 * join only when there is nothing else to show. Videos never page here
 * (they have their own tiles).
 */
export function heroPhotos(input: Pick<ProfileViewInput, 'media' | 'primaryPhotoUrl'>): HeroPhoto[] {
  const images = input.media
    .map((m, index) => ({ m, index }))
    .filter(({ m }) => m.kind === 'IMAGE');
  const toPhoto = ({ m, index }: { m: MediaAssetView; index: number }): HeroPhoto => ({
    id: m.id,
    url: m.url,
    shotType: m.shotType,
    capturedAt: m.capturedAt,
    mediaIndex: index,
  });
  const main = images.filter(({ m }) => m.shotType === null || !TAB_GRID_SHOTS.includes(m.shotType));
  const pool = main.length > 0 ? main : images;
  const isCover = ({ m }: { m: MediaAssetView }) =>
    m.isPrimary || (input.primaryPhotoUrl !== null && m.url === input.primaryPhotoUrl);
  // Searched among every photo, so a cover that is a digitals shot still leads.
  const cover = images.find(isCover);
  const ordered = cover ? [cover, ...pool.filter((entry) => entry !== cover)] : pool;
  const photos = ordered.map(toPhoto);
  if (
    input.primaryPhotoUrl !== null &&
    !images.some(({ m }) => m.url === input.primaryPhotoUrl) &&
    !cover
  ) {
    photos.unshift({
      id: COVER_ONLY_PHOTO_ID,
      url: input.primaryPhotoUrl,
      shotType: null,
      capturedAt: null,
      mediaIndex: null,
    });
  }
  return photos;
}

/** A shot type with a label on the photo: the typed slots and natural photos. */
export type LabelledShot = TypedPhotoSlot | 'NATURAL';

/** The labelled slots; OTHER (portfolio) carries no shot label. */
export function heroShotType(photo: Pick<HeroPhoto, 'shotType'>): LabelledShot | null {
  if (photo.shotType === 'NATURAL') return 'NATURAL';
  return isTypedPhotoSlot(photo.shotType) ? photo.shotType : null;
}

export const HERO_LABEL_SEPARATOR = ' · ';

/**
 * The one chip over a photo: "Natural headshot · 1/4", the shot label alone
 * for a single photo, the position alone for an unlabelled one, or null
 * (no chip) for a single unlabelled photo.
 */
export function heroLabelText(
  photo: Pick<HeroPhoto, 'shotType'>,
  position: { readonly index: number; readonly total: number },
  shot: (slot: LabelledShot) => string,
): string | null {
  const slot = heroShotType(photo);
  const parts = [
    slot !== null ? shot(slot) : null,
    position.total > 1 ? `${position.index + 1}/${position.total}` : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(HERO_LABEL_SEPARATOR) : null;
}

/**
 * The OLDEST capture date among some photos, so a line never makes a set
 * look newer than it is. Null when no photo says when it was taken.
 */
export function photosFromDate(photos: readonly Pick<HeroPhoto, 'capturedAt'>[]): string | null {
  let oldest: { iso: string; time: number } | null = null;
  for (const { capturedAt } of photos) {
    if (capturedAt === null) continue;
    const time = Date.parse(capturedAt);
    if (Number.isNaN(time)) continue;
    if (oldest === null || time < oldest.time) oldest = { iso: capturedAt, time };
  }
  return oldest?.iso ?? null;
}

/** Previous / next page, clamped (the pager does not wrap). */
export function stepPhotoIndex(index: number, delta: number, count: number): number {
  if (count <= 0) return 0;
  return Math.min(Math.max(index + delta, 0), count - 1);
}

// -----------------------------------------------------------------------------
// Rows (descriptors: the screen supplies the words)
// -----------------------------------------------------------------------------

type HairPart =
  | { readonly field: 'hairColor'; readonly value: NonNullable<TalentPublicView['hairColor']> }
  | { readonly field: 'hairTexture'; readonly value: NonNullable<TalentPublicView['hairTexture']> }
  | { readonly field: 'hairLength'; readonly value: NonNullable<TalentPublicView['hairLength']> };

export type AppearanceRow =
  | { readonly key: 'gender'; readonly value: GenderIdentity }
  | { readonly key: 'nationality'; readonly code: string }
  | { readonly key: 'eyes'; readonly value: NonNullable<TalentPublicView['eyeColor']> }
  | { readonly key: 'hair'; readonly parts: readonly HairPart[] }
  | { readonly key: 'facialHair'; readonly value: FacialHair }
  | { readonly key: 'skin'; readonly value: NonNullable<TalentPublicView['skinTone']> }
  | { readonly key: 'build'; readonly value: NonNullable<TalentPublicView['build']> }
  | { readonly key: 'height'; readonly cm: number };

/** The gender answer that says nothing: no row. */
const UNSAID_GENDER: GenderIdentity = 'PREFER_NOT_TO_SAY';

/**
 * "Appearance": Gender, Nationality, Eyes, Hair (colour · texture · length),
 * Facial hair, Skin, Build, Height — the rows with an answer. Nationality
 * reaches only the owner and casting viewers (null for anyone else, so no
 * row); an older server sends neither B9 key (no rows).
 */
export function appearanceRows(
  input: ProfileViewInput & Pick<TalentPublicView, 'hairLength' | 'genderIdentity' | 'gender'>,
): AppearanceRow[] {
  const rows: AppearanceRow[] = [];
  const gender = viewGenderIdentity(input);
  if (gender !== null && gender !== UNSAID_GENDER) rows.push({ key: 'gender', value: gender });
  const nationality = nationalityOf(input);
  if (nationality !== null) rows.push({ key: 'nationality', code: nationality });
  if (input.eyeColor !== null) rows.push({ key: 'eyes', value: input.eyeColor });
  const hair: HairPart[] = [];
  if (input.hairColor !== null) hair.push({ field: 'hairColor', value: input.hairColor });
  if (input.hairTexture !== null) hair.push({ field: 'hairTexture', value: input.hairTexture });
  if (input.hairLength != null) hair.push({ field: 'hairLength', value: input.hairLength });
  if (hair.length > 0) rows.push({ key: 'hair', parts: hair });
  const { facialHair } = designFieldsDraft(input);
  if (facialHair !== null) rows.push({ key: 'facialHair', value: facialHair });
  if (input.skinTone !== null) rows.push({ key: 'skin', value: input.skinTone });
  if (input.build) rows.push({ key: 'build', value: input.build });
  if (input.heightCm !== null) rows.push({ key: 'height', cm: input.heightCm });
  return rows;
}

export type AvailabilityRow =
  | { readonly key: 'basedIn'; readonly governorate: string; readonly city: string | null }
  | {
      readonly key: 'travel';
      readonly readiness: TravelReadiness;
      /** The governorates of SELECTED_GOVERNORATES, else empty. */
      readonly governorates: readonly string[];
    }
  | { readonly key: 'travelOpen' }
  | { readonly key: 'remoteWork'; readonly available: boolean }
  | { readonly key: 'schedule'; readonly value: WorkSchedule }
  | { readonly key: 'passport'; readonly hasPassport: boolean };

/**
 * "Availability & travel": where they are based, how far they travel (the
 * readiness answer read on the new list, with the chosen governorates; else
 * the old open-to-travel switch when on), remote work and the schedule (B9),
 * and the passport answer. The work status is the pill under the name, so
 * it is not repeated here.
 */
export function availabilityRows(
  input: ProfileViewInput & Pick<TalentPublicView, 'governorate' | 'city'>,
): AvailabilityRow[] {
  const rows: AvailabilityRow[] = [];
  if (input.governorate) rows.push({ key: 'basedIn', governorate: input.governorate, city: input.city });
  const readiness = coerceTravelReadiness(input.travelReadiness);
  if (readiness !== null) {
    const governorates = readiness === 'SELECTED_GOVERNORATES' ? (input.travelGovernorates ?? []) : [];
    rows.push({ key: 'travel', readiness, governorates });
  } else if (input.openToTravel) rows.push({ key: 'travelOpen' });
  const { remoteWork, workSchedule } = designFieldsDraft(input);
  if (remoteWork !== null) rows.push({ key: 'remoteWork', available: remoteWork });
  if (workSchedule !== null) rows.push({ key: 'schedule', value: workSchedule });
  if (input.hasPassport !== null) rows.push({ key: 'passport', hasPassport: input.hasPassport });
  return rows;
}

export type ExperienceRow =
  | { readonly key: 'acting' | 'modeling' | 'commercial'; readonly level: ExperienceLevel }
  | { readonly key: 'completedBookings'; readonly count: number };

/**
 * "Professional experience": the level per field the talent answered
 * (Acting, Modeling, Commercial — the design's order, B9), then the
 * bookings completed on ON-SET.
 */
export function experienceRows(
  input: Pick<
    ProfileViewInput,
    'onSetCreditCount' | 'actingExperience' | 'modelingExperience' | 'commercialExperience'
  >,
): ExperienceRow[] {
  const rows: ExperienceRow[] = [];
  const draft = designFieldsDraft(input);
  if (draft.actingExperience !== null) rows.push({ key: 'acting', level: draft.actingExperience });
  if (draft.modelingExperience !== null) rows.push({ key: 'modeling', level: draft.modelingExperience });
  if (draft.commercialExperience !== null) rows.push({ key: 'commercial', level: draft.commercialExperience });
  const count = input.onSetCreditCount ?? 0;
  if (count > 0) rows.push({ key: 'completedBookings', count });
  return rows;
}

// -----------------------------------------------------------------------------
// The work-type tabs' design fields (B9)
// -----------------------------------------------------------------------------

/** The Acting facts panel's B9 rows: each empty when not answered. */
export interface ActingPreferences {
  readonly specializations: readonly TalentSpecialization[];
  readonly experience: ExperienceLevel | null;
  readonly genres: readonly ActingGenre[];
  readonly rolePreferences: readonly RolePreference[];
}

export function actingPreferences(input: ProfileViewInput): ActingPreferences {
  const draft = designFieldsDraft(input);
  return {
    specializations: draft.specializations.filter((value) =>
      (ACTOR_SPECIALIZATIONS as readonly string[]).includes(value),
    ),
    experience: draft.actingExperience,
    genres: draft.actingGenres,
    rolePreferences: draft.rolePreferences,
  };
}

/** The Commercial tab's "Commercial skills" panel. */
export interface CommercialSkills {
  /** The commercial specializations, as tags. */
  readonly specializations: readonly TalentSpecialization[];
  readonly experience: ExperienceLevel | null;
  readonly onCameraSpeaking: boolean | null;
  readonly industries: readonly Industry[];
  /** What the talent makes as a content creator (the design's "Content creator / UGC"). */
  readonly contentTypes: readonly ContentType[];
}

export function commercialSkills(input: ProfileViewInput): CommercialSkills {
  const draft = designFieldsDraft(input);
  return {
    specializations: draft.specializations.filter((value) =>
      (COMMERCIAL_SPECIALIZATIONS as readonly string[]).includes(value),
    ),
    experience: draft.commercialExperience,
    onCameraSpeaking: draft.onCameraSpeaking,
    industries: draft.preferredIndustries,
    contentTypes: draft.contentTypes,
  };
}

export function hasCommercialSkills(input: ProfileViewInput): boolean {
  const skills = commercialSkills(input);
  return (
    skills.specializations.length > 0 ||
    skills.experience !== null ||
    skills.onCameraSpeaking !== null ||
    skills.industries.length > 0 ||
    skills.contentTypes.length > 0
  );
}

/** The Modeling tab's "Modeling preferences" panel, besides the model kinds. */
export interface ModelingDetails {
  readonly preferences: readonly ModelingPreference[];
  readonly experience: ExperienceLevel | null;
}

export function modelingDetails(input: ProfileViewInput): ModelingDetails {
  const draft = designFieldsDraft(input);
  return { preferences: draft.modelingPreferences, experience: draft.modelingExperience };
}

export type TrustRow =
  | { readonly key: 'identity'; readonly verified: boolean }
  | { readonly key: 'reviews'; readonly average: number; readonly count: number }
  | { readonly key: 'photos'; readonly recent: boolean; readonly oldest: string | null };

/**
 * "Reviews & trust": the ID check (always: verified or not is an answer),
 * the rating once there is a review, and how recent the profile photos are
 * (once a photo says when it was taken).
 */
export function trustRows(
  input: ProfileViewInput & Pick<TalentPublicView, 'idVerifiedAt'>,
  now: Date = new Date(),
): TrustRow[] {
  const rows: TrustRow[] = [{ key: 'identity', verified: input.idVerifiedAt !== null }];
  if (input.ratingCount > 0 && input.ratingAvg !== null) {
    rows.push({ key: 'reviews', average: input.ratingAvg, count: input.ratingCount });
  }
  const months = oldestTypedSlotAgeMonths(input.media, now);
  const oldest = photosFromDate(heroPhotos(input));
  if (months !== null || oldest !== null) {
    rows.push({ key: 'photos', recent: months !== null && freshnessState(months) === 0, oldest });
  }
  return rows;
}

/** "Portfolio & links": the stage name (when it differs from the name) and the links. */
export function stageNameOf(input: Pick<TalentPublicView, 'stageName' | 'displayName'>): string | null {
  const stage = input.stageName?.trim() ?? '';
  return stage.length > 0 && stage !== input.displayName.trim() ? stage : null;
}

export type BodyMeasurementKey = 'chest' | 'waist' | 'hips' | 'inseam' | 'shoulders';

type ClothingSize = NonNullable<TalentPublicView['clothingSize']>;

export type MeasurementRow =
  | { readonly key: 'height' | BodyMeasurementKey; readonly cm: number }
  | { readonly key: 'weight'; readonly kg: number }
  | { readonly key: 'clothing' | 'topSize'; readonly size: ClothingSize }
  | { readonly key: 'shoe'; readonly eu: number };

const BODY_MEASUREMENTS: readonly {
  readonly key: BodyMeasurementKey;
  readonly field: 'chestCm' | 'waistCm' | 'hipsCm' | 'inseamCm' | 'shouldersCm';
}[] = [
  { key: 'chest', field: 'chestCm' },
  { key: 'waist', field: 'waistCm' },
  { key: 'hips', field: 'hipsCm' },
  { key: 'inseam', field: 'inseamCm' },
  { key: 'shoulders', field: 'shouldersCm' },
];

/**
 * "Measurements", in the design's order where the API has the value:
 * Height, Chest, Waist, Hips, Clothing, Top size, Shoes, Weight, Inseam,
 * Shoulders. Filled cells only. Chest, waist, hips, inseam and shoulders
 * reach only the owner and verified producers (null for anyone else, so no
 * cell); the sizes reach every audience.
 */
export function measurementRows(input: ProfileViewInput): MeasurementRow[] {
  const rows: MeasurementRow[] = [];
  if (input.heightCm !== null) rows.push({ key: 'height', cm: input.heightCm });
  const body = (key: BodyMeasurementKey) => {
    const field = BODY_MEASUREMENTS.find((entry) => entry.key === key)?.field;
    const cm = field ? input[field] : null;
    if (typeof cm === 'number') rows.push({ key, cm });
  };
  body('chest');
  body('waist');
  body('hips');
  if (input.clothingSize !== null) rows.push({ key: 'clothing', size: input.clothingSize });
  if (input.topSize != null) rows.push({ key: 'topSize', size: input.topSize });
  if (input.shoeSizeEu !== null) rows.push({ key: 'shoe', eu: input.shoeSizeEu });
  if (input.weightKg !== null) rows.push({ key: 'weight', kg: input.weightKg });
  body('inseam');
  body('shoulders');
  return rows;
}

// -----------------------------------------------------------------------------
// Photos and videos of the tabs
// -----------------------------------------------------------------------------

/** Digitals, 3 across on the Modeling tab (up to SHOT_TYPE_LIMITS.DIGITALS). */
export function digitalsPhotos(input: Pick<ProfileViewInput, 'media'>): HeroPhoto[] {
  return photosOfShot(input, 'DIGITALS').slice(0, SHOT_TYPE_LIMITS.DIGITALS);
}

/** Natural photos, 3 across on the Commercial tab, in the talent's order. */
export function naturalPhotos(input: Pick<ProfileViewInput, 'media'>): HeroPhoto[] {
  return photosOfShot(input, 'NATURAL').slice(0, SHOT_TYPE_LIMITS.NATURAL);
}

/** The introduction video (one active VIDEO at most), or null. */
export function introVideoOf(input: Pick<ProfileViewInput, 'media'>): MediaAssetView | null {
  return input.media.find((m) => m.kind === 'VIDEO' && m.isIntro === true) ?? null;
}

/**
 * The designated showreel (one active VIDEO at most), or null. A video is
 * the intro or the showreel, never both; the intro never shows as the reel.
 */
export function showreelOf(input: Pick<ProfileViewInput, 'media'>): MediaAssetView | null {
  return input.media.find((m) => m.kind === 'VIDEO' && m.isShowreel && m.isIntro !== true) ?? null;
}

export interface ProfileVideo {
  readonly id: string;
  readonly posterUrl: string | null;
  readonly durationMs: number | null;
  /** Index in `media`, for the full-screen viewer (which plays videos). */
  readonly mediaIndex: number;
}

/**
 * The talent's videos other than the showreel and the intro, in gallery
 * order: the Acting tab's "Performance samples".
 */
export function otherVideos(input: Pick<ProfileViewInput, 'media'>): ProfileVideo[] {
  return input.media
    .map((m, index) => ({ m, index }))
    .filter(({ m }) => m.kind === 'VIDEO' && !m.isShowreel && m.isIntro !== true)
    .map(({ m, index }) => ({ id: m.id, posterUrl: m.thumbUrl, durationMs: m.durationMs, mediaIndex: index }));
}

/**
 * The voice sample (UX phase B3b), or null: absent on a server before it,
 * and only an AUDIO asset with a URL counts.
 */
export function voiceSampleOf(input: Pick<ProfileViewInput, 'voiceSample'>): MediaAssetView | null {
  const sample = input.voiceSample;
  return sample && sample.kind === 'AUDIO' && sample.url ? sample : null;
}

// -----------------------------------------------------------------------------
// Availability (work status, UX phase B3a)
// -----------------------------------------------------------------------------

export type ProfileAvailability = EffectiveAvailability;

/**
 * The work status under the name, as it reads today: a B3a server's status
 * and date, or an older server's BUSY / NOT_LOOKING read as the new list
 * (src/shared/enums/value-mapping.ts). Null when the server sends none or a
 * status this build doesn't know (responses aren't parsed at runtime, so a
 * newer server's status hides the pill rather than showing a raw enum).
 */
export function availabilityOf(
  input: Pick<ProfileViewInput, 'availabilityStatus' | 'busyUntil' | 'availableFrom'>,
  now: Date = new Date(),
): ProfileAvailability | null {
  return effectiveAvailability(input, platformToday(now));
}

export type AvailabilityTone = 'success' | 'warning' | 'neutral';

/**
 * Green only for "Open to work" (a confirmed state); Limited amber-soft; Not
 * available neutral.
 */
export function availabilityTone(status: AvailabilityStatus): AvailabilityTone {
  switch (status) {
    case AvailabilityStatuses.OPEN:
      return 'success';
    case AvailabilityStatuses.LIMITED:
      return 'warning';
    default:
      return 'neutral';
  }
}

// -----------------------------------------------------------------------------
// The owner's editors
// -----------------------------------------------------------------------------

/**
 * The owner's editors. The profile itself opens only the availability
 * editor (from the status pill); Profile / account in Settings lists the
 * rest. The screens map each to its route (src/lib/profile-edit-routes.ts).
 */
export const ProfileEditTargets = {
  IntroVideo: 'introVideo',
  PlayingAge: 'playingAge',
  Showreel: 'showreel',
  Credits: 'credits',
  Training: 'training',
  NaturalPhotos: 'naturalPhotos',
  LookChanges: 'lookChanges',
  RecentBrands: 'recentBrands',
  NotOpenTo: 'notOpenTo',
  WorkTypes: 'workTypes',
  Height: 'height',
  Sizes: 'sizes',
  Digitals: 'digitals',
  Measurements: 'measurements',
  Availability: 'availability',
} as const;

export type ProfileEditTarget = (typeof ProfileEditTargets)[keyof typeof ProfileEditTargets];

/**
 * The owner's way into an editor: the press handler for a target, or
 * undefined on a screen with no editors (producer, preview).
 */
export type ProfileEditHandler = (target: ProfileEditTarget) => (() => void) | undefined;

/** A handler for screens with no editors (producer, preview). */
export const NO_PROFILE_EDITOR: ProfileEditHandler = () => undefined;

// -----------------------------------------------------------------------------
// Training, recent brands
// -----------------------------------------------------------------------------

/** "Workshop · Cairo · 2024": the parts that are there. */
export function trainingParts(entry: { title: string; place: string | null; year: number | null }): string[] {
  return [entry.title, entry.place, entry.year !== null ? String(entry.year) : null].filter(
    (part): part is string => part !== null && part.length > 0,
  );
}

/**
 * Brands in the last 12 months, newest month first. The owner is sent
 * every entry; only the window shows, as for producers. The brand name is
 * kept wherever the payload has it (a producer's payload has it only when
 * the talent chose to show it).
 */
export function recentBrandRows(
  input: Pick<ProfileViewInput, 'recentBrands'>,
  now: Date = new Date(),
): RecentBrandView[] {
  return (input.recentBrands ?? [])
    .filter((entry) => isRecentBrandMonth(entry.month, now))
    .slice()
    .sort((a, b) => (a.month < b.month ? 1 : a.month > b.month ? -1 : 0));
}

// -----------------------------------------------------------------------------
// Sections per tab
// -----------------------------------------------------------------------------

export const ProfileSections = {
  // Overview
  IntroVideo: 'introVideo',
  About: 'about',
  Languages: 'languages',
  Skills: 'skills',
  Appearance: 'appearance',
  Availability: 'availability',
  Experience: 'experience',
  Reviews: 'reviews',
  Links: 'links',
  // Acting
  Showreel: 'showreel',
  ActingFacts: 'actingFacts',
  PerformanceSamples: 'performanceSamples',
  Credits: 'credits',
  // Commercial
  NaturalPhotos: 'naturalPhotos',
  CommercialSkills: 'commercialSkills',
  CommercialDetails: 'commercialDetails',
  // Commercial and Modeling
  Measurements: 'measurements',
  // Modeling
  Digitals: 'digitals',
  ModelingPreferences: 'modelingPreferences',
} as const;

export type ProfileSection = (typeof ProfileSections)[keyof typeof ProfileSections];

/** Everything tabSections reads (the profile, with the screen's credits count). */
export type ProfileBookInput = ProfileViewInput &
  Pick<
    TalentPublicView,
    'hairLength' | 'genderIdentity' | 'gender' | 'governorate' | 'city' | 'idVerifiedAt' | 'stageName' | 'displayName'
  >;

function hasSkills(input: ProfileViewInput): boolean {
  return input.skillsDetailed.length > 0 || input.skills.length > 0;
}

function hasAnyCredits(input: ProfileBookInput): boolean {
  return (input.onSetCreditCount ?? 0) > 0 || input.externalCredits.length > 0;
}

/**
 * The Acting facts panel: specialization, playing age, experience, genres,
 * training and role preferences, when there.
 */
export function hasActingFacts(input: ProfileViewInput): boolean {
  const acting = actingPreferences(input);
  return (
    playingAgeRange(input) !== null ||
    (input.training?.length ?? 0) > 0 ||
    acting.specializations.length > 0 ||
    acting.experience !== null ||
    acting.genres.length > 0 ||
    acting.rolePreferences.length > 0
  );
}

/** The Commercial details panel: brands, look changes, not open to. */
export function hasCommercialDetails(input: ProfileViewInput, now: Date = new Date()): boolean {
  return (
    recentBrandRows(input, now).length > 0 || input.lookChanges.length > 0 || (input.notOpenTo?.length ?? 0) > 0
  );
}

/** The Modeling preferences panel: the model kinds, the preferences or the experience level. */
export function hasModelingPreferences(input: ProfileViewInput): boolean {
  const details = modelingDetails(input);
  return modelKinds(input.categories).length > 0 || details.preferences.length > 0 || details.experience !== null;
}

/**
 * The sections of one tab, in screen order — the same in every mode, and
 * only those with something in them (owner decision: rows with data only).
 */
export function tabSections(tab: ProfileScreenTab, input: ProfileBookInput, now: Date = new Date()): ProfileSection[] {
  const out: ProfileSection[] = [];
  const add = (section: ProfileSection, when: boolean) => {
    if (when) out.push(section);
  };
  switch (tab) {
    case ProfileTabs.Overview:
      add(ProfileSections.IntroVideo, introVideoOf(input) !== null);
      add(ProfileSections.About, Boolean(input.bio?.trim()));
      add(
        ProfileSections.Languages,
        input.languages.length > 0 || input.dialects.length > 0 || voiceSampleOf(input) !== null,
      );
      add(ProfileSections.Skills, hasSkills(input));
      add(ProfileSections.Appearance, appearanceRows(input).length > 0);
      add(ProfileSections.Availability, availabilityRows(input).length > 0);
      add(ProfileSections.Experience, experienceRows(input).length > 0);
      add(ProfileSections.Reviews, trustRows(input, now).length > 0);
      add(ProfileSections.Links, stageNameOf(input) !== null || input.socialLinks.length > 0);
      break;
    case ProfileTabs.Acting:
      add(ProfileSections.Showreel, showreelOf(input) !== null);
      add(ProfileSections.ActingFacts, hasActingFacts(input));
      add(ProfileSections.PerformanceSamples, otherVideos(input).length > 0);
      add(ProfileSections.Credits, hasAnyCredits(input));
      break;
    case ProfileTabs.Commercial:
      add(ProfileSections.NaturalPhotos, naturalPhotos(input).length > 0);
      add(ProfileSections.CommercialSkills, hasCommercialSkills(input));
      add(ProfileSections.CommercialDetails, hasCommercialDetails(input, now));
      // Measurements join a tab with something of its own (everyone has a
      // height; it alone never opens a tab).
      add(ProfileSections.Measurements, out.length > 0 && measurementRows(input).length > 0);
      break;
    case ProfileTabs.Modeling:
      add(ProfileSections.Digitals, digitalsPhotos(input).length > 0);
      add(ProfileSections.ModelingPreferences, hasModelingPreferences(input));
      add(ProfileSections.Measurements, out.length > 0 && measurementRows(input).length > 0);
      break;
  }
  return out;
}

/** The book's tabs in the design's order. */
export const BOOK_TABS: readonly ProfileScreenTab[] = [
  ProfileTabs.Overview,
  ProfileTabs.Acting,
  ProfileTabs.Commercial,
  ProfileTabs.Modeling,
];

/**
 * The tabs on screen: Overview, Acting, Commercial, Modeling, in that order
 * (the design's four), each one only while it has something to show. A tab
 * with nothing in it would be an empty page with nothing to do there (the
 * profile has no empty prompts), so it is left out; with Overview alone the
 * tab bar is not drawn.
 */
export function visibleTabs(input: ProfileBookInput, now: Date = new Date()): ProfileScreenTab[] {
  return BOOK_TABS.filter((tab) => tab === ProfileTabs.Overview || tabSections(tab, input, now).length > 0);
}
