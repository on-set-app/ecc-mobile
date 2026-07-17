// =============================================================================
// Talent profile — layout constants shared by the hero, gallery, and
// viewer. One place so the parallax math, tile geometry, and curation cap
// stay in sync across components.
// =============================================================================

/** Hero fills the screen width at 3:4 portrait… */
export const HERO_ASPECT_RATIO = 3 / 4;
/** …but never more than this fraction of the screen height. */
export const HERO_MAX_HEIGHT_RATIO = 0.62;

/** Scroll distance (px) over which the overlaid identity fades out. */
export const HERO_TITLE_FADE_START_RATIO = 0.35;
export const HERO_TITLE_FADE_END_RATIO = 0.7;

/** Gallery tiles: portrait 3:4, three per row (Instagram 2026 grid). */
export const GALLERY_COLUMNS = 3;
export const GALLERY_TILE_ASPECT = 3 / 4;
/** Curation cap — tiles shown before "Show all (N)" (Spotlight pattern). */
export const GALLERY_INITIAL_COUNT = 6;
