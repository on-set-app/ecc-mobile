import { MEDIA_MAX_VIDEO_BYTES } from '@/src/shared/dto/media';
import {
  TAPE_LIMIT_SEC_DEFAULT,
  TAPE_LIMIT_SEC_MAX,
  TAPE_LIMIT_SEC_MIN,
  TAPE_MIN_TAKE_SEC,
} from '@/src/shared/constants/tape';

// =============================================================================
// Recording limits (ON-SET Phase 5 studio).
// -----------------------------------------------------------------------------
// Pure functions so the rules are unit-testable without a camera.
// =============================================================================

/**
 * The camera hard-stops slightly below the upload ceiling.
 *
 * A recording that reaches MEDIA_MAX_VIDEO_BYTES exactly would be rejected
 * by the presign after the talent has already performed, which is the worst
 * possible moment to fail. The margin buys room for container overhead that
 * lands after the last frame.
 */
export const RECORDING_SIZE_MARGIN_BYTES = 4 * 1024 * 1024;
export const MAX_RECORDING_BYTES =
  MEDIA_MAX_VIDEO_BYTES - RECORDING_SIZE_MARGIN_BYTES;

/**
 * Recording resolution. 720p keeps a full-length take comfortably inside
 * the upload cap without a transcoder, which is what lets the studio run in
 * Expo Go. Casting review does not benefit from 1080p; a reliable upload
 * does.
 *
 * Note: expo-camera documents `videoQuality` as taking effect on Android.
 * iOS picks its own preset, which is why MAX_RECORDING_BYTES exists as the
 * cross-platform backstop rather than being belt-and-braces.
 */
export const RECORDING_VIDEO_QUALITY = '720p' as const;

/**
 * Resolve the per-request cap into something safe to hand the camera.
 *
 * The server already validates this range, but a request row written before
 * the range existed — or by a future build — must not be able to talk this
 * client into recording something the upload will refuse.
 */
export function resolveTapeLimitSec(raw: number | null | undefined): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return TAPE_LIMIT_SEC_DEFAULT;
  }
  return Math.min(Math.max(Math.round(raw), TAPE_LIMIT_SEC_MIN), TAPE_LIMIT_SEC_MAX);
}

/** A take shorter than this isn't a performance — it's a misfire. */
export function isTakeTooShort(durationMs: number): boolean {
  return durationMs < TAPE_MIN_TAKE_SEC * 1000;
}

/** `m:ss`, for the elapsed/limit readout and take-rail badges. */
export function formatTakeClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}
