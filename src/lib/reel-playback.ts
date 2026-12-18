// =============================================================================
// Reel playback maths (production round 2, W6: full-screen reel viewer).
// -----------------------------------------------------------------------------
// Pure helpers behind ReelVideo's timeline: clock labels, progress, scrub
// position and seek steps. Times are in seconds, the unit expo-video uses.
// Digits stay Western in both languages (PRODUCT.md), so the labels need no
// locale.
// =============================================================================

export const REEL_PLAYBACK = {
  /** How often the player reports its position. 0.1 s keeps the thin bar smooth. */
  TIME_UPDATE_INTERVAL_S: 0.1,
  /** VoiceOver / TalkBack increment and decrement on the timeline. */
  A11Y_SEEK_STEP_S: 5,
  /** Live seeks while scrubbing are throttled so a remote file is not flooded. */
  SCRUB_SEEK_INTERVAL_MS: 120,
  /** The pause mark shown after a tap resumes playback stays this long. */
  TAP_GLYPH_MS: 600,
  /** Within this much of the end, the elapsed label shows the total. */
  END_TOLERANCE_S: 0.05,
} as const;

const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

function usableSeconds(seconds: number): number {
  return Number.isFinite(seconds) && seconds > 0 ? seconds : 0;
}

function clock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const rest = totalSeconds % SECONDS_PER_MINUTE;
  return `${minutes}:${String(rest).padStart(2, '0')}`;
}

/** Elapsed time as m:ss, floored so it never shows a second not yet played. */
export function formatPlaybackClock(seconds: number): string {
  return clock(Math.floor(usableSeconds(seconds)));
}

/** A total length as m:ss, rounded like the duration badge on poster tiles. */
export function formatPlaybackTotal(seconds: number): string {
  return clock(Math.round(usableSeconds(seconds)));
}

/** The elapsed label: the total once playback reaches the end, so both agree. */
export function formatElapsed(current: number, duration: number, ended: boolean): string {
  const atEnd =
    usableSeconds(duration) > 0 && current >= duration - REEL_PLAYBACK.END_TOLERANCE_S;
  return ended || atEnd ? formatPlaybackTotal(duration) : formatPlaybackClock(current);
}

/**
 * The player's duration once its metadata loads; until then the stored
 * length (ms) the server or gallery sent with the item.
 */
export function resolveDurationSeconds(
  playerDuration: number,
  fallbackMs: number | null,
): number {
  const fromPlayer = usableSeconds(playerDuration);
  if (fromPlayer > 0) return fromPlayer;
  return fallbackMs !== null && fallbackMs > 0 ? fallbackMs / MS_PER_SECOND : 0;
}

/** Share of the video played, 0..1 (0 while the duration is unknown). */
export function progressFraction(current: number, duration: number): number {
  const total = usableSeconds(duration);
  return total > 0 ? clamp01(current / total) : 0;
}

/**
 * Where a finger sits along the timeline, 0..1 from the reading start.
 * `locationX` is physical (from the left edge) on both platforms; in Arabic
 * the bar fills from the right, so the fraction is mirrored.
 */
export function scrubFraction(locationX: number, trackWidth: number, isRtl: boolean): number {
  if (!(trackWidth > 0)) return 0;
  const fromLeft = clamp01(locationX / trackWidth);
  return isRtl ? 1 - fromLeft : fromLeft;
}

/** Seconds at a fraction of the timeline. */
export function timeAtFraction(fraction: number, duration: number): number {
  return clamp01(fraction) * usableSeconds(duration);
}

/** A seek by `deltaSeconds`, held inside the video. */
export function seekByStep(current: number, duration: number, deltaSeconds: number): number {
  const total = usableSeconds(duration);
  return Math.min(total, Math.max(0, current + deltaSeconds));
}

/** Throttle for live seeks while the finger moves along the timeline. */
export function shouldSeekDuringScrub(
  lastSeekAt: number | null,
  now: number,
  interval: number = REEL_PLAYBACK.SCRUB_SEEK_INTERVAL_MS,
): boolean {
  return lastSeekAt === null || now - lastSeekAt >= interval;
}
