import type { MediaAssetView } from '../shared/dto/media';

// =============================================================================
// The introduction video editor (talent profile phase, B1): pick one of the
// talent's own library videos, or none. No in-app recording: a new video is
// added in the gallery first. A video is the intro or the showreel, never
// both: making the showreel the intro takes it off the showreel (and no other
// video is promoted).
// =============================================================================

export interface IntroVideoOption {
  readonly id: string;
  readonly posterUrl: string | null;
  readonly durationMs: number | null;
  readonly createdAt: string;
  /** The intro now. */
  readonly isIntro: boolean;
  /** The showreel now: choosing it as the intro takes it off the showreel. */
  readonly isShowreel: boolean;
}

/** The talent's videos, in gallery order. */
export function introVideoOptions(media: readonly MediaAssetView[]): IntroVideoOption[] {
  return media
    .filter((asset) => asset.kind === 'VIDEO')
    .map((asset) => ({
      id: asset.id,
      posterUrl: asset.thumbUrl,
      durationMs: asset.durationMs,
      createdAt: asset.createdAt,
      isIntro: asset.isIntro === true,
      isShowreel: asset.isShowreel && asset.isIntro !== true,
    }));
}

/** The current intro's id, or null. */
export function currentIntroId(options: readonly IntroVideoOption[]): string | null {
  return options.find((option) => option.isIntro)?.id ?? null;
}

export type IntroVideoChange =
  | { readonly kind: 'set'; readonly id: string }
  | { readonly kind: 'clear'; readonly id: string }
  | null;

/**
 * The one request that moves the intro from `current` to `chosen`: POST
 * /media/:id/intro (which clears the previous intro itself), DELETE on the
 * current one for "none", or nothing when unchanged.
 */
export function introVideoChange(current: string | null, chosen: string | null): IntroVideoChange {
  if (current === chosen) return null;
  if (chosen !== null) return { kind: 'set', id: chosen };
  return current !== null ? { kind: 'clear', id: current } : null;
}
