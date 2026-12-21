import { SHOT_TYPE_LIMITS, type MediaAssetView } from '../shared/dto/media';
import {
  isRecentBrandMonth,
  type RecentBrandView,
  type TabReadyMap,
  type TalentPublicView,
  type UpdateTalentProfileInput,
} from '../shared/dto/talent';
import {
  ANY_MODELING_CATEGORY,
  AvailabilityStatuses,
  AvailabilityStatusValues,
  MODELING_TALENT_CATEGORIES,
  type AvailabilityStatus,
  type ProfileTab as WorkTypeTab,
  type ShotType,
  type TalentCategory,
} from '../shared/enums';
import { isReadinessItemKey, type ReadinessItemKey } from '../shared/taxonomy/profile';

import { isTypedPhotoSlot, type TypedPhotoSlot } from './freshness';
import { LOCATION_PRECISION } from './profile-visibility';
import { modelKinds, profileTabs, ProfileTabs, type ProfileScreenTab } from './profile-tabs';

// =============================================================================
// Talent profile view model (talent profile phase, M2) — what the profile
// screen shows, decided here so it is tested once for both modes. Pure: no
// React, no i18n. The screen turns the descriptors into words.
// -----------------------------------------------------------------------------
// Modes:
//   owner     — the talent's own Profile tab: editable, empty states invite
//               the next step.
//   producer  — a producer viewing the talent: only what is filled in.
//   preview   — the talent's "Preview profile": the producer layout with no
//               actions, over what a producer would be sent.
//
// The input is the TalentPublicView as the DTO parses it, including the
// talent profile phase's fields (backend contract draft 1). Those are
// optional: a server before the phase sends none of them, and then the
// screen looks exactly as it did before (no owner empty states for data the
// server cannot store). Once the server sends a key, its default is null or
// [] (and OPEN for the status), so "the key is there" is how the owner's
// empty states know the field can be filled in.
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
  | 'readiness'
  | 'sectionsSavedAt'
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

/** The owner's own age switches (from /talents/me), for the preview. */
export type OwnAgePrivacy = Pick<TalentPublicView, 'hideAge' | 'ageAlwaysHidden'>;

/**
 * The owner's profile as a producer would be sent it, for "Preview profile":
 * no private fields, no age when the talent hides it (or is a minor), and
 * the governorate only when the talent chose that. Owner-only settings go.
 * `own` carries the age switches from the owner's own profile: the public
 * read may not send them, and the preview must not show an age they hide.
 * Profile phase: recent brands as a producer gets them, the checklist
 * reduced to ready-per-tab, no "saved". Chest / waist / hips stay: the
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
 * talent · Model"). MODEL ("any modeling type") drops out once a specific
 * model kind is there, so the line never says modeling twice.
 */
export function typeLineCategories(categories: readonly TalentCategory[]): TalentCategory[] {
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
 * natural photos on Commercial.
 */
const TAB_GRID_SHOTS: readonly { readonly shotType: ShotType; readonly tab: WorkTypeTab }[] = [
  { shotType: 'DIGITALS', tab: 'MODELING' },
  { shotType: 'NATURAL', tab: 'COMMERCIAL' },
];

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
 * the gallery's other photos in the talent's order. Digitals have their own
 * grid on the Modeling tab and natural photos on the Commercial tab; a
 * talent without that tab gets them at the end of the hero instead, and with
 * it they join only when there is nothing else to show. Videos never page
 * here (they have their own sections).
 */
export function heroPhotos(
  input: Pick<ProfileViewInput, 'media' | 'primaryPhotoUrl' | 'categories'>,
): HeroPhoto[] {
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
  const tabs = profileTabs(input.categories);
  const gridOf = (m: MediaAssetView) => TAB_GRID_SHOTS.find((grid) => grid.shotType === m.shotType);
  const main = images.filter(({ m }) => gridOf(m) === undefined);
  // Grid shots whose tab the talent does not have: at the end, in grid order.
  const homeless = TAB_GRID_SHOTS.filter((grid) => !tabs.includes(grid.tab)).flatMap((grid) =>
    images.filter(({ m }) => m.shotType === grid.shotType),
  );
  const shown = [...main, ...homeless];
  const pool = shown.length > 0 ? shown : images;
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
 * The chip over a photo: "Headshot · Nov 2026", either half alone, or null
 * when the photo has neither (no chip).
 */
export function heroLabelText(
  photo: Pick<HeroPhoto, 'shotType' | 'capturedAt'>,
  words: {
    readonly shot: (slot: LabelledShot) => string;
    readonly month: (iso: string) => string;
  },
): string | null {
  const slot = heroShotType(photo);
  const parts = [
    slot !== null ? words.shot(slot) : null,
    photo.capturedAt !== null ? words.month(photo.capturedAt) : null,
  ].filter((part): part is string => part !== null);
  return parts.length > 0 ? parts.join(HERO_LABEL_SEPARATOR) : null;
}

/**
 * "Photos from <month>": the OLDEST capture date among the hero photos, so
 * the line never makes a set look newer than it is. Null when no photo says
 * when it was taken.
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

export type LookPart =
  | { readonly field: 'weightKg'; readonly value: number }
  | { readonly field: 'clothingSize'; readonly value: NonNullable<TalentPublicView['clothingSize']> }
  | { readonly field: 'shoeSizeEu'; readonly value: number }
  | { readonly field: 'hairColor'; readonly value: NonNullable<TalentPublicView['hairColor']> }
  | { readonly field: 'hairTexture'; readonly value: NonNullable<TalentPublicView['hairTexture']> }
  | { readonly field: 'eyeColor'; readonly value: NonNullable<TalentPublicView['eyeColor']> }
  | { readonly field: 'skinTone'; readonly value: NonNullable<TalentPublicView['skinTone']> };

export type LookRowKey = 'weight' | 'clothingShoe' | 'hair' | 'eyesSkin';

export interface LookRow {
  readonly key: LookRowKey;
  readonly parts: readonly LookPart[];
}

/** "Look & sizes" for producers: Weight · Clothing · Shoe · Hair · Eyes · Skin. */
export function lookRows(input: ProfileViewInput): LookRow[] {
  const rows: { key: LookRowKey; parts: (LookPart | null)[] }[] = [
    {
      key: 'weight',
      parts: [input.weightKg !== null ? { field: 'weightKg', value: input.weightKg } : null],
    },
    {
      key: 'clothingShoe',
      parts: [
        input.clothingSize !== null ? { field: 'clothingSize', value: input.clothingSize } : null,
        input.shoeSizeEu !== null ? { field: 'shoeSizeEu', value: input.shoeSizeEu } : null,
      ],
    },
    {
      key: 'hair',
      parts: [
        input.hairColor !== null ? { field: 'hairColor', value: input.hairColor } : null,
        input.hairTexture !== null ? { field: 'hairTexture', value: input.hairTexture } : null,
      ],
    },
    {
      key: 'eyesSkin',
      parts: [
        input.eyeColor !== null ? { field: 'eyeColor', value: input.eyeColor } : null,
        input.skinTone !== null ? { field: 'skinTone', value: input.skinTone } : null,
      ],
    },
  ];
  return rows
    .map((row) => ({ key: row.key, parts: row.parts.filter((p): p is LookPart => p !== null) }))
    .filter((row) => row.parts.length > 0);
}

export type AvailabilityRow =
  | { readonly key: 'status'; readonly availability: ProfileAvailability }
  | { readonly key: 'travel'; readonly readiness: NonNullable<TalentPublicView['travelReadiness']> }
  | { readonly key: 'travelOpen' }
  | { readonly key: 'passport'; readonly hasPassport: boolean };

/**
 * "Availability & travel": the work status (once the server sends it), how
 * far they travel (the readiness answer, else the old open-to-travel switch
 * when on) and the passport answer.
 */
export function availabilityRows(input: ProfileViewInput): AvailabilityRow[] {
  const rows: AvailabilityRow[] = [];
  const availability = availabilityOf(input);
  if (availability !== null) rows.push({ key: 'status', availability });
  if (input.travelReadiness !== null) rows.push({ key: 'travel', readiness: input.travelReadiness });
  else if (input.openToTravel) rows.push({ key: 'travelOpen' });
  if (input.hasPassport !== null) rows.push({ key: 'passport', hasPassport: input.hasPassport });
  return rows;
}

export type BodyMeasurementKey = 'chest' | 'waist' | 'hips';

export type MeasurementRow =
  | { readonly key: 'height' | BodyMeasurementKey; readonly cm: number | null }
  | { readonly key: 'clothing'; readonly size: NonNullable<TalentPublicView['clothingSize']> | null }
  | { readonly key: 'shoe'; readonly eu: number | null };

const BODY_MEASUREMENTS: readonly { readonly key: BodyMeasurementKey; readonly field: 'chestCm' | 'waistCm' | 'hipsCm' }[] = [
  { key: 'chest', field: 'chestCm' },
  { key: 'waist', field: 'waistCm' },
  { key: 'hips', field: 'hipsCm' },
];

/**
 * Modeling "Measurements": Height, Chest, Waist, Hips, Clothing, Shoe. The
 * owner sees every row, an empty one with an "Add"; a producer sees filled
 * rows only. Chest, waist and hips are there once the server sends them
 * (a producer it does not show them to gets null, so no row).
 */
export function measurementRows(input: ProfileViewInput, mode: ProfileMode): MeasurementRow[] {
  const rows: MeasurementRow[] = [{ key: 'height', cm: input.heightCm }];
  for (const { key, field } of BODY_MEASUREMENTS) {
    const cm = input[field];
    if (cm !== undefined) rows.push({ key, cm });
  }
  rows.push({ key: 'clothing', size: input.clothingSize });
  rows.push({ key: 'shoe', eu: input.shoeSizeEu });
  return isProducerLayout(mode) ? rows.filter(isMeasurementFilled) : rows;
}

export function isMeasurementFilled(row: MeasurementRow): boolean {
  switch (row.key) {
    case 'clothing':
      return row.size !== null;
    case 'shoe':
      return row.eu !== null;
    default:
      return row.cm !== null;
  }
}

// -----------------------------------------------------------------------------
// Digitals
// -----------------------------------------------------------------------------

/** A server before the profile phase keeps ONE digitals photo (a new one supersedes it). */
export const LEGACY_DIGITALS_CAPACITY = 1;

/** How many digitals the grid holds: 4 since the profile phase (SHOT_TYPE_LIMITS). */
export function digitalsCapacity(input: Pick<ProfileViewInput, 'availabilityStatus'>): number {
  return knowsProfilePhase(input) ? SHOT_TYPE_LIMITS.DIGITALS : LEGACY_DIGITALS_CAPACITY;
}

export type DigitalsTile =
  | { readonly kind: 'photo'; readonly photo: HeroPhoto }
  | { readonly kind: 'add' };

/**
 * How many digitals today's gallery editor can hold: its DIGITALS slot is
 * one photo that a new upload replaces. M3 brings the 4-photo editor; until
 * then the profile only offers "Add" while the gallery can really add one.
 */
export const GALLERY_DIGITALS_CAPACITY = LEGACY_DIGITALS_CAPACITY;

/** Whether "Add digitals" can lead anywhere today (no false promise of 4). */
export function canAddDigitals(input: Pick<ProfileViewInput, 'media'>): boolean {
  return photosOfShot(input, 'DIGITALS').length < GALLERY_DIGITALS_CAPACITY;
}

/**
 * Digitals, 2 across (up to 4 from the server). The owner gets one dashed
 * "Add" tile while the grid is not full and the gallery can add one.
 */
export function digitalsTiles(
  input: Pick<ProfileViewInput, 'media' | 'availabilityStatus'>,
  mode: ProfileMode,
  capacity: number = digitalsCapacity(input),
): DigitalsTile[] {
  const photos: DigitalsTile[] = photosOfShot(input, 'DIGITALS')
    .slice(0, capacity)
    .map((photo) => ({ kind: 'photo', photo }));
  if (mode === ProfileModes.Owner && photos.length < capacity && canAddDigitals(input)) {
    return [...photos, { kind: 'add' }];
  }
  return photos;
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

/** The talent's videos other than the showreel and the intro, in gallery order. */
export function otherVideos(input: Pick<ProfileViewInput, 'media'>): ProfileVideo[] {
  return input.media
    .map((m, index) => ({ m, index }))
    .filter(({ m }) => m.kind === 'VIDEO' && !m.isShowreel && m.isIntro !== true)
    .map(({ m, index }) => ({ id: m.id, posterUrl: m.thumbUrl, durationMs: m.durationMs, mediaIndex: index }));
}

// -----------------------------------------------------------------------------
// Availability (work status)
// -----------------------------------------------------------------------------

export interface ProfileAvailability {
  readonly status: AvailabilityStatus;
  /** `YYYY-MM-DD`, only while BUSY (and may be missing even then). */
  readonly busyUntil: string | null;
}

/**
 * The work status under the name, or null when the server does not send one
 * or sends a status this build doesn't know (responses aren't parsed at
 * runtime, so a newer server's status hides the pill rather than showing a
 * raw enum).
 */
export function availabilityOf(
  input: Pick<ProfileViewInput, 'availabilityStatus' | 'busyUntil'>,
): ProfileAvailability | null {
  const status: unknown = input.availabilityStatus;
  if (typeof status !== 'string' || !(AvailabilityStatusValues as readonly string[]).includes(status)) return null;
  if (input.availabilityStatus === undefined) return null;
  const busy = input.availabilityStatus === AvailabilityStatuses.BUSY;
  // Delta 1: a BUSY with no date reads OPEN.
  if (busy && !input.busyUntil) return { status: AvailabilityStatuses.OPEN, busyUntil: null };
  return { status: input.availabilityStatus, busyUntil: busy ? (input.busyUntil ?? null) : null };
}

export type AvailabilityTone = 'success' | 'warning' | 'neutral';

/**
 * Green only for "Open to work" (a confirmed state); Busy amber-soft; Not
 * looking neutral. Responses aren't parsed at runtime, so a status a newer
 * server adds is neutral too.
 */
export function availabilityTone(status: AvailabilityStatus): AvailabilityTone {
  switch (status) {
    case AvailabilityStatuses.OPEN:
      return 'success';
    case AvailabilityStatuses.BUSY:
      return 'warning';
    default:
      return 'neutral';
  }
}

/** The owner's choice in the status menu. BUSY carries its day. */
export type AvailabilityChoice =
  | { readonly status: typeof AvailabilityStatuses.OPEN | typeof AvailabilityStatuses.NOT_LOOKING }
  | { readonly status: typeof AvailabilityStatuses.BUSY; readonly busyUntil: string };

/**
 * The PATCH /talents/me body for a choice. OPEN and NOT_LOOKING send no day
 * (writing them clears it server-side; B1 refuses a day with them).
 */
export function availabilityPatch(choice: AvailabilityChoice): UpdateTalentProfileInput {
  return choice.status === AvailabilityStatuses.BUSY
    ? { availabilityStatus: choice.status, busyUntil: choice.busyUntil }
    : { availabilityStatus: choice.status };
}

/** The profile with the choice applied, for the optimistic update. */
export function withAvailability<T extends Pick<TalentPublicView, 'availabilityStatus' | 'busyUntil'>>(
  profile: T,
  next: Pick<TalentPublicView, 'availabilityStatus' | 'busyUntil'>,
): T {
  return { ...profile, availabilityStatus: next.availabilityStatus, busyUntil: next.busyUntil };
}

export type AvailabilityFields = Pick<TalentPublicView, 'availabilityStatus' | 'busyUntil'>;

/** The status fields of a profile (what the owner's status sync tracks). */
export function availabilityFieldsOf(profile: AvailabilityFields): AvailabilityFields {
  return { availabilityStatus: profile.availabilityStatus, busyUntil: profile.busyUntil ?? null };
}

export function sameAvailabilityFields(a: AvailabilityFields, b: AvailabilityFields): boolean {
  return a.availabilityStatus === b.availabilityStatus && (a.busyUntil ?? null) === (b.busyUntil ?? null);
}

/**
 * The PATCH body for wanted status fields. Always carries the status (a lone
 * busyUntil is refused, delta 1); the day only with BUSY.
 */
export function availabilityFieldsPatch(fields: AvailabilityFields): UpdateTalentProfileInput {
  if (fields.availabilityStatus === AvailabilityStatuses.BUSY && fields.busyUntil) {
    return availabilityPatch({ status: AvailabilityStatuses.BUSY, busyUntil: fields.busyUntil });
  }
  if (fields.availabilityStatus === AvailabilityStatuses.NOT_LOOKING) {
    return availabilityPatch({ status: AvailabilityStatuses.NOT_LOOKING });
  }
  return availabilityPatch({ status: AvailabilityStatuses.OPEN });
}

/** A choice as the fields it writes. */
export function choiceFields(choice: AvailabilityChoice): Pick<TalentPublicView, 'availabilityStatus' | 'busyUntil'> {
  return {
    availabilityStatus: choice.status,
    busyUntil: choice.status === AvailabilityStatuses.BUSY ? choice.busyUntil : null,
  };
}

// -----------------------------------------------------------------------------
// Readiness (owner, per work-type tab; contract B4)
// -----------------------------------------------------------------------------

export interface ReadinessCard {
  readonly tab: WorkTypeTab;
  readonly done: number;
  readonly total: number;
  readonly ready: boolean;
  /** The first item still to do, in checklist order; null when ready (or unknown). */
  readonly next: ReadinessItemKey | null;
  /**
   * Where the next item's hint leads, or null when nothing today can do it
   * (digitals past the gallery's one slot). The screen may still have no
   * editor for the target (ProfileEditHandler).
   */
  readonly nextTarget: ProfileEditTarget | null;
}

/**
 * The owner's "<Tab> profile · n of 4" card at the top of a work-type tab.
 * Producers never see it (their tabReady is for ranking only).
 */
export function readinessCard(
  input: Pick<ProfileViewInput, 'readiness' | 'media'>,
  tab: ProfileScreenTab,
  mode: ProfileMode,
): ReadinessCard | null {
  if (mode !== ProfileModes.Owner || tab === ProfileTabs.Overview) return null;
  const entry = input.readiness?.find((r) => r.tab === tab);
  if (entry === undefined || entry.total <= 0) return null;
  const pending = entry.ready
    ? undefined
    : entry.items.find((item) => !item.done && isReadinessItemKey(item.key));
  const next = pending !== undefined && isReadinessItemKey(pending.key) ? pending.key : null;
  const nextTarget =
    next === null || (next === 'digitals' && !canAddDigitals(input)) ? null : READINESS_EDIT_TARGET[next];
  return {
    tab,
    done: Math.min(entry.done, entry.total),
    total: entry.total,
    ready: entry.ready,
    next,
    nextTarget,
  };
}

// -----------------------------------------------------------------------------
// The owner's edit hooks
// -----------------------------------------------------------------------------

/**
 * What an owner's "Edit" / "Add" opens. The screen maps each to a route
 * (src/screens/talent-profile/profile-routes.ts); the editors for the
 * profile phase's fields (M3) replace those routes, not these names.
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
} as const;

export type ProfileEditTarget = (typeof ProfileEditTargets)[keyof typeof ProfileEditTargets];

/**
 * The owner's way into an editor: the press handler for a target, or
 * undefined while no editor can change that field yet (M3 builds them).
 * With undefined, the profile shows the empty-state line with no button,
 * and a readiness hint that is plain text.
 */
export type ProfileEditHandler = (target: ProfileEditTarget) => (() => void) | undefined;

/** A handler for screens with no editors (producer, preview). */
export const NO_PROFILE_EDITOR: ProfileEditHandler = () => undefined;

/** Where a readiness item's hint line takes the owner. */
export const READINESS_EDIT_TARGET: Readonly<Record<ReadinessItemKey, ProfileEditTarget>> = {
  playing_age: ProfileEditTargets.PlayingAge,
  showreel: ProfileEditTargets.Showreel,
  credit: ProfileEditTargets.Credits,
  training: ProfileEditTargets.Training,
  natural_photos: ProfileEditTargets.NaturalPhotos,
  look_changes: ProfileEditTargets.LookChanges,
  recent_brands: ProfileEditTargets.RecentBrands,
  not_open_to: ProfileEditTargets.NotOpenTo,
  model_kind: ProfileEditTargets.WorkTypes,
  sizes: ProfileEditTargets.Sizes,
  digitals: ProfileEditTargets.Digitals,
  measurements: ProfileEditTargets.Measurements,
};

// -----------------------------------------------------------------------------
// Training, recent brands, not open to
// -----------------------------------------------------------------------------

/** "Workshop · Cairo · 2024": the parts that are there. */
export function trainingParts(entry: { title: string; place: string | null; year: number | null }): string[] {
  return [entry.title, entry.place, entry.year !== null ? String(entry.year) : null].filter(
    (part): part is string => part !== null && part.length > 0,
  );
}

/**
 * "Brands in the last 12 months", newest month first. The owner is sent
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

/** True when the talent saved this section with nothing in it (the answer "none"). */
export function answeredNone(
  input: Pick<ProfileViewInput, 'sectionsSavedAt'>,
  section: 'recentBrands' | 'notOpenTo' | 'lookChanges',
  values: readonly unknown[],
): boolean {
  return values.length === 0 && Boolean(input.sectionsSavedAt?.[section]);
}

// -----------------------------------------------------------------------------
// Sections per tab and mode
// -----------------------------------------------------------------------------

export const ProfileSections = {
  Readiness: 'readiness',
  IntroVideo: 'introVideo',
  PlayingAge: 'playingAge',
  Training: 'training',
  NaturalPhotos: 'naturalPhotos',
  RecentBrands: 'recentBrands',
  NotOpenTo: 'notOpenTo',
  About: 'about',
  Skills: 'skills',
  Videos: 'videos',
  Manage: 'manage',
  Languages: 'languages',
  Look: 'look',
  Availability: 'availability',
  Reviews: 'reviews',
  Links: 'links',
  Showreel: 'showreel',
  Credits: 'credits',
  LookChanges: 'lookChanges',
  ModelKinds: 'modelKinds',
  Digitals: 'digitals',
  Measurements: 'measurements',
} as const;

export type ProfileSection = (typeof ProfileSections)[keyof typeof ProfileSections];

function hasSkills(input: ProfileViewInput): boolean {
  return input.skillsDetailed.length > 0 || input.skills.length > 0;
}

/** Whether the talent's work types give them an Acting tab. */
function hasActingTab(input: Pick<ProfileViewInput, 'categories'>): boolean {
  return profileTabs(input.categories).includes(ProfileTabs.Acting);
}

function hasAnyCredits(input: ProfileViewInput): boolean {
  return (input.onSetCreditCount ?? 0) > 0 || input.externalCredits.length > 0;
}

/**
 * The sections of one tab, in screen order. The owner gets a section with an
 * empty state where the producer would get nothing, so the owner always has
 * a way to fill it in; Overview's "Manage your profile" is owner-only and the
 * producer gets the facts as rows instead.
 */
export function tabSections(
  tab: ProfileScreenTab,
  mode: ProfileMode,
  input: ProfileViewInput,
): ProfileSection[] {
  const owner = mode === ProfileModes.Owner;
  const out: ProfileSection[] = [];
  const add = (section: ProfileSection, when: boolean) => {
    if (when) out.push(section);
  };
  const phase = knowsProfilePhase(input);
  // The owner's ready card leads every work-type tab (with the server's checklist).
  add(ProfileSections.Readiness, readinessCard(input, tab, mode) !== null);
  switch (tab) {
    case ProfileTabs.Overview: {
      // Without an Acting tab, the showreel and the credits live here, so
      // they never vanish (shown when there is something, in both modes).
      const actingHere = !hasActingTab(input);
      add(ProfileSections.IntroVideo, (owner && phase) || introVideoOf(input) !== null);
      add(ProfileSections.About, owner || Boolean(input.bio));
      add(ProfileSections.Skills, owner || hasSkills(input));
      add(ProfileSections.Showreel, actingHere && showreelOf(input) !== null);
      add(ProfileSections.Videos, otherVideos(input).length > 0);
      add(ProfileSections.Manage, owner);
      add(ProfileSections.Languages, !owner && (input.languages.length > 0 || input.dialects.length > 0));
      add(ProfileSections.Look, !owner && lookRows(input).length > 0);
      add(ProfileSections.Availability, !owner && availabilityRows(input).length > 0);
      add(ProfileSections.Credits, actingHere && hasAnyCredits(input));
      // Reviews & credits always has the trust checks row (the owner's too).
      add(ProfileSections.Reviews, true);
      add(ProfileSections.Links, input.socialLinks.length > 0);
      break;
    }
    case ProfileTabs.Acting:
      add(
        ProfileSections.PlayingAge,
        (owner && input.playingAgeMin !== undefined) || playingAgeRange(input) !== null,
      );
      add(ProfileSections.Showreel, owner || showreelOf(input) !== null);
      add(ProfileSections.Training, (owner && input.training !== undefined) || (input.training?.length ?? 0) > 0);
      add(ProfileSections.Credits, owner || hasAnyCredits(input));
      break;
    case ProfileTabs.Commercial:
      add(ProfileSections.NaturalPhotos, (owner && phase) || naturalPhotos(input).length > 0);
      add(
        ProfileSections.RecentBrands,
        (owner && input.recentBrands !== undefined) || recentBrandRows(input).length > 0,
      );
      add(ProfileSections.LookChanges, owner || input.lookChanges.length > 0);
      add(ProfileSections.NotOpenTo, (owner && input.notOpenTo !== undefined) || (input.notOpenTo?.length ?? 0) > 0);
      break;
    case ProfileTabs.Modeling:
      add(ProfileSections.ModelKinds, modelKinds(input.categories).length > 0);
      add(ProfileSections.Digitals, digitalsTiles(input, mode).length > 0);
      add(ProfileSections.Measurements, measurementRows(input, mode).length > 0);
      break;
  }
  return out;
}

/**
 * The tabs on screen: Overview, then the talent's work-type tabs. A producer
 * never gets a tab with nothing in it; the owner keeps it, with its empty
 * states.
 */
export function visibleTabs(mode: ProfileMode, input: ProfileViewInput): ProfileScreenTab[] {
  return profileTabs(input.categories).filter(
    (tab) =>
      tab === ProfileTabs.Overview ||
      mode === ProfileModes.Owner ||
      tabSections(tab, mode, input).length > 0,
  );
}
