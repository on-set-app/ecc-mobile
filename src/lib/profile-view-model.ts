import type { MediaAssetView } from '../shared/dto/media';
import type { TalentPublicView } from '../shared/dto/talent';
import { ANY_MODELING_CATEGORY, MODELING_TALENT_CATEGORIES, type TalentCategory } from '../shared/enums';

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
// The input is today's TalentPublicView, exactly as the DTO parses it (Zod
// drops keys it does not know, so nothing here reads fields the contract has
// not added yet). The backend contract for this phase adds playing age and
// chest / waist / hips: each joins as one more StatCell / MeasurementRow
// kind, so the screen's switch statements are the only other place to grow.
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
> & {
  /** ON-SET credits (completed bookings), when the screen has them. */
  readonly onSetCreditCount?: number;
};

// -----------------------------------------------------------------------------
// Privacy
// -----------------------------------------------------------------------------

/**
 * Never shown to a producer (decision 2). The backend stops sending them on
 * producer-facing payloads; the producer layout never renders them, and the
 * producer screens drop them on arrival too, in case an older server still
 * sends them.
 */
export const PRODUCER_HIDDEN_FIELDS = [
  'bloodType',
  'maritalStatus',
  'educationLevel',
  'allergies',
] as const satisfies readonly (keyof TalentPublicView)[];

/** A copy without the fields a producer must not see. */
export function withoutProducerHiddenFields<T extends TalentPublicView>(profile: T): T {
  const cleared = Object.fromEntries(PRODUCER_HIDDEN_FIELDS.map((field) => [field, null]));
  return { ...profile, ...cleared };
}

/** The owner's own age switches (from /talents/me), for the preview. */
export type OwnAgePrivacy = Pick<TalentPublicView, 'hideAge' | 'ageAlwaysHidden'>;

/**
 * The owner's profile as a producer would be sent it, for "Preview profile":
 * no private fields, no age when the talent hides it (or is a minor), and
 * the governorate only when the talent chose that. Owner-only settings go.
 * `own` carries the age switches from the owner's own profile: the public
 * read may not send them, and the preview must not show an age they hide.
 */
export function asProducerSees<T extends TalentPublicView>(profile: T, own?: OwnAgePrivacy): T {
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
  };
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

/** Playing age joins as `{ kind: 'playingAge'; min; max }` with the contract. */
export type StatCell =
  | { readonly kind: 'height'; readonly cm: number }
  | { readonly kind: 'age'; readonly years: number }
  | { readonly kind: 'rating'; readonly average: number; readonly count: number };

/**
 * Height · Age (when shown; the playing age takes this cell once the
 * contract sends it) · Rating with its review count (only once there is a
 * review). Up to three cells, or none.
 */
export function statCells(input: ProfileViewInput): StatCell[] {
  const cells: StatCell[] = [];
  if (input.heightCm !== null) cells.push({ kind: 'height', cm: input.heightCm });
  const age = shownAge(input);
  if (age !== null) cells.push({ kind: 'age', years: age });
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

/** Id of the cover when it is not one of the gallery's photos. */
export const COVER_ONLY_PHOTO_ID = 'cover';

/**
 * The hero pager's photos: the cover first (always, whatever its slot), then
 * the gallery's other photos in the talent's order. Digitals have their own
 * grid on the Modeling tab; a talent without that tab gets them at the end
 * of the hero instead, and with it they join only when there is nothing
 * else to show. Videos never page here (they have their own sections).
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
  const nonDigitals = images.filter(({ m }) => m.shotType !== 'DIGITALS');
  const digitals = images.filter(({ m }) => m.shotType === 'DIGITALS');
  const hasModelingTab = profileTabs(input.categories).includes(ProfileTabs.Modeling);
  const pool = !hasModelingTab
    ? [...nonDigitals, ...digitals]
    : nonDigitals.length > 0
      ? nonDigitals
      : images;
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

/** The labelled slots; OTHER (portfolio) carries no shot label. */
export function heroShotType(photo: Pick<HeroPhoto, 'shotType'>): TypedPhotoSlot | null {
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
    readonly shot: (slot: TypedPhotoSlot) => string;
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
  | { readonly key: 'travel'; readonly readiness: NonNullable<TalentPublicView['travelReadiness']> }
  | { readonly key: 'travelOpen' }
  | { readonly key: 'passport'; readonly hasPassport: boolean };

/**
 * "Availability & travel": how far they travel (the readiness answer, else
 * the old open-to-travel switch when on) and the passport answer. The work
 * status row joins when the contract's availabilityStatus lands.
 */
export function availabilityRows(input: ProfileViewInput): AvailabilityRow[] {
  const rows: AvailabilityRow[] = [];
  if (input.travelReadiness !== null) rows.push({ key: 'travel', readiness: input.travelReadiness });
  else if (input.openToTravel) rows.push({ key: 'travelOpen' });
  if (input.hasPassport !== null) rows.push({ key: 'passport', hasPassport: input.hasPassport });
  return rows;
}

/** Chest, waist and hips join as more `cm` keys with the contract. */
export type MeasurementRow =
  | { readonly key: 'height'; readonly cm: number | null }
  | { readonly key: 'clothing'; readonly size: NonNullable<TalentPublicView['clothingSize']> | null }
  | { readonly key: 'shoe'; readonly eu: number | null };

/**
 * Modeling "Measurements": Height, Clothing, Shoe (chest, waist and hips go
 * after Height once the contract sends them). The owner sees every row, an
 * empty one with an "Add"; a producer sees filled rows only.
 */
export function measurementRows(input: ProfileViewInput, mode: ProfileMode): MeasurementRow[] {
  const rows: MeasurementRow[] = [{ key: 'height', cm: input.heightCm }];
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
    case 'height':
      return row.cm !== null;
  }
}

// -----------------------------------------------------------------------------
// Digitals
// -----------------------------------------------------------------------------

/**
 * How many digitals the grid holds. Today the DIGITALS slot keeps ONE photo
 * (a new one supersedes it), so the owner's "Add" tile shows only while it
 * is empty. Raise to 4 when the backend keeps four (readiness, B4).
 */
export const DIGITALS_CAPACITY = 1;

export type DigitalsTile =
  | { readonly kind: 'photo'; readonly photo: HeroPhoto }
  | { readonly kind: 'add' };

export function digitalsTiles(
  input: Pick<ProfileViewInput, 'media'>,
  mode: ProfileMode,
  capacity: number = DIGITALS_CAPACITY,
): DigitalsTile[] {
  const photos: DigitalsTile[] = input.media
    .map((m, index) => ({ m, index }))
    .filter(({ m }) => m.kind === 'IMAGE' && m.shotType === 'DIGITALS')
    .map(({ m, index }) => ({
      kind: 'photo',
      photo: { id: m.id, url: m.url, shotType: m.shotType, capturedAt: m.capturedAt, mediaIndex: index },
    }));
  if (mode === ProfileModes.Owner && photos.length < capacity) return [...photos, { kind: 'add' }];
  return photos;
}

/** The designated showreel (one active VIDEO at most), or null. */
export function showreelOf(input: Pick<ProfileViewInput, 'media'>): MediaAssetView | null {
  return input.media.find((m) => m.kind === 'VIDEO' && m.isShowreel) ?? null;
}

export interface ProfileVideo {
  readonly id: string;
  readonly posterUrl: string | null;
  readonly durationMs: number | null;
  /** Index in `media`, for the full-screen viewer (which plays videos). */
  readonly mediaIndex: number;
}

/** The talent's videos other than the showreel, in gallery order. */
export function otherVideos(input: Pick<ProfileViewInput, 'media'>): ProfileVideo[] {
  return input.media
    .map((m, index) => ({ m, index }))
    .filter(({ m }) => m.kind === 'VIDEO' && !m.isShowreel)
    .map(({ m, index }) => ({ id: m.id, posterUrl: m.thumbUrl, durationMs: m.durationMs, mediaIndex: index }));
}

// -----------------------------------------------------------------------------
// Sections per tab and mode
// -----------------------------------------------------------------------------

export const ProfileSections = {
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
  switch (tab) {
    case ProfileTabs.Overview: {
      // Without an Acting tab, the showreel and the credits live here, so
      // they never vanish (shown when there is something, in both modes).
      const actingHere = !hasActingTab(input);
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
      add(ProfileSections.Showreel, owner || showreelOf(input) !== null);
      add(ProfileSections.Credits, owner || hasAnyCredits(input));
      break;
    case ProfileTabs.Commercial:
      add(ProfileSections.LookChanges, owner || input.lookChanges.length > 0);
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
