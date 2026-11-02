import { Platform } from 'react-native';

// =============================================================================
// Video duration for tape submits (QA 2026-11-02).
// -----------------------------------------------------------------------------
// The API now requires `durationMs` on a tape submit (a missing one used to
// skip the 60 s cap). Pickers report it on native, but the web picker
// returns null — so on web the duration is read from the file's metadata
// through a detached <video> element. Null means "could not tell", and the
// caller refuses the submit with a message rather than sending none.
// =============================================================================

const METADATA_TIMEOUT_MS = 10_000;

/** A positive whole number of milliseconds, or null. */
export function normaliseDurationMs(value: number | null | undefined): number | null {
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  return Math.round(value);
}

function readWebDurationMs(uri: string): Promise<number | null> {
  if (typeof document === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const done = (value: number | null) => {
      clearTimeout(timer);
      video.removeAttribute('src');
      resolve(value);
    };
    const timer = setTimeout(() => done(null), METADATA_TIMEOUT_MS);
    video.preload = 'metadata';
    video.onloadedmetadata = () => done(normaliseDurationMs(video.duration * 1000));
    video.onerror = () => done(null);
    video.src = uri;
  });
}

export async function resolveVideoDurationMs(
  uri: string,
  reportedMs: number | null | undefined,
): Promise<number | null> {
  const reported = normaliseDurationMs(reportedMs);
  if (reported !== null) return reported;
  return Platform.OS === 'web' ? readWebDurationMs(uri) : null;
}
