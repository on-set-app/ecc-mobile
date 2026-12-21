import { SHOT_TYPE_LIMITS, type MediaAssetView } from '../shared/dto/media';
import type { ShotType } from '../shared/enums';

// =============================================================================
// The gallery editor's labelled photos (talent profile phase, contract B1 and
// delta 1). Pure, so the slot counting is tested without a render harness.
//   - HEADSHOT, FULL_BODY, PROFILE and THREE_QUARTER hold one photo each: a
//     new upload replaces it.
//   - DIGITALS holds up to 4 and NATURAL up to 6 (SHOT_TYPE_LIMITS); past
//     that the server answers 409 MEDIA_SLOT_FULL {shotType, max}, from
//     upload-url (before any bytes move) and from a relabel PATCH.
//   - OTHER (portfolio) and videos are limited by the gallery cap only.
// A server from before the phase keeps one digitals photo and knows no
// NATURAL, so the editor offers neither past that.
// =============================================================================

/** The labelled shot types, in the gallery's order (industry order, then natural). */
export const GALLERY_SHOT_GROUPS = [
  'HEADSHOT',
  'FULL_BODY',
  'PROFILE',
  'THREE_QUARTER',
  'DIGITALS',
  'NATURAL',
] as const satisfies readonly ShotType[];
export type GalleryShotGroup = (typeof GALLERY_SHOT_GROUPS)[number];

/** Every shot type a photo can be relabelled to, portfolio last. */
export const RELABEL_SHOT_TYPES: readonly ShotType[] = [...GALLERY_SHOT_GROUPS, 'OTHER'];

/** A server before the phase: one digitals photo, no natural photos. */
const LEGACY_SHOT_LIMITS: Readonly<Partial<Record<GalleryShotGroup, number>>> = {
  DIGITALS: 1,
  NATURAL: 0,
};

/**
 * How many photos a labelled shot type holds on this server; null for OTHER
 * (only the gallery cap applies). `phase` = the server knows the profile
 * phase (knowsProfilePhase).
 */
export function galleryShotLimit(shotType: ShotType, phase: boolean): number | null {
  if (shotType === 'OTHER') return null;
  if (!phase) return LEGACY_SHOT_LIMITS[shotType] ?? SHOT_TYPE_LIMITS[shotType];
  return SHOT_TYPE_LIMITS[shotType];
}

/** The groups this server offers (no NATURAL before the phase). */
export function galleryShotGroups(phase: boolean): GalleryShotGroup[] {
  return GALLERY_SHOT_GROUPS.filter((group) => (galleryShotLimit(group, phase) ?? 0) > 0);
}

/** A group whose one photo a new upload replaces (the server supersedes it). */
export function isReplaceSlot(group: GalleryShotGroup, phase: boolean): boolean {
  return galleryShotLimit(group, phase) === 1;
}

/**
 * Whether an upload into this group fills a new cell: the upload then
 * carries addToSlot (delta 2). Without it the server replaces the first
 * digital, the pre-phase behaviour a one-photo slot keeps.
 */
export function addsToSlot(group: GalleryShotGroup, phase: boolean): boolean {
  return !isReplaceSlot(group, phase);
}

/** The active photos of a shot type, in gallery order. */
export function photosOfGroup(assets: readonly MediaAssetView[], shotType: ShotType): MediaAssetView[] {
  return assets.filter((asset) => asset.kind === 'IMAGE' && asset.shotType === shotType);
}

/** Portfolio: videos and the photos no labelled group on this server holds. */
export function isPortfolioAsset(asset: MediaAssetView, phase: boolean): boolean {
  if (asset.kind !== 'IMAGE' || asset.shotType === null) return true;
  return !(galleryShotGroups(phase) as readonly string[]).includes(asset.shotType);
}

/**
 * Room left in a shot type; null when unlimited (OTHER). `movingId` is a
 * photo about to be relabelled into it: one already of that type takes no
 * new room.
 */
export function shotTypeRoom(
  assets: readonly MediaAssetView[],
  shotType: ShotType,
  phase: boolean,
  movingId?: string,
): number | null {
  const limit = galleryShotLimit(shotType, phase);
  if (limit === null) return null;
  const held = photosOfGroup(assets, shotType).filter((asset) => asset.id !== movingId).length;
  return Math.max(0, limit - held);
}

export interface RelabelChoice {
  readonly shotType: ShotType;
  /** The photo's own type now (relabelling to it changes nothing). */
  readonly current: boolean;
  /** No room: the server would answer 409 MEDIA_SLOT_FULL. */
  readonly full: boolean;
}

/**
 * The shot types a photo can move to, in gallery order with portfolio last.
 * A one-photo type that is taken counts as full: PATCH never replaces a
 * photo (delta 1).
 */
export function relabelChoices(
  photo: MediaAssetView,
  assets: readonly MediaAssetView[],
  phase: boolean,
): RelabelChoice[] {
  const offered: readonly ShotType[] = [...galleryShotGroups(phase), 'OTHER'];
  const own: ShotType = photo.shotType ?? 'OTHER';
  return offered.map((shotType) => {
    const current = shotType === own;
    return { shotType, current, full: !current && shotTypeRoom(assets, shotType, phase, photo.id) === 0 };
  });
}

const MEDIA_SLOT_FULL = 'MEDIA_SLOT_FULL';

function hasCode(value: unknown, code: string): boolean {
  return typeof value === 'object' && value !== null && (value as { code?: unknown }).code === code;
}

/**
 * The 409 MEDIA_SLOT_FULL behind a failed upload or relabel, or null. An
 * upload wraps the API error (UploadError.cause); a relabel throws it as is.
 */
export function slotFullError(err: unknown): unknown {
  if (hasCode(err, MEDIA_SLOT_FULL)) return err;
  const cause = typeof err === 'object' && err !== null ? (err as { cause?: unknown }).cause : undefined;
  return hasCode(cause, MEDIA_SLOT_FULL) ? cause : null;
}
