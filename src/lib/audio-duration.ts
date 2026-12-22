import { createVideoPlayer } from 'expo-video';

// =============================================================================
// The length of a local audio file, read with expo-video's player (it loads
// audio-only sources too), so the voice sample's 60 s rule is checked before
// upload without another native dependency. Best effort: null when the file
// does not load within the timeout; the server checks the length then.
// The length is as the player gives it, not rounded (checkVoiceSampleDuration
// in voice-sample.ts makes it whole milliseconds).
// =============================================================================

const READ_TIMEOUT_MS = 4000;
const MS_PER_SECOND = 1000;

export function readAudioDurationMs(uri: string, timeoutMs: number = READ_TIMEOUT_MS): Promise<number | null> {
  return new Promise((resolve) => {
    let player: ReturnType<typeof createVideoPlayer>;
    try {
      player = createVideoPlayer({ uri });
    } catch {
      resolve(null);
      return;
    }
    let settled = false;
    const finish = (durationMs: number | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      subscription.remove();
      player.release();
      resolve(durationMs);
    };
    const subscription = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay') {
        const seconds = player.duration;
        finish(Number.isFinite(seconds) && seconds > 0 ? seconds * MS_PER_SECOND : null);
      } else if (status === 'error') {
        finish(null);
      }
    });
    const timer = setTimeout(() => finish(null), timeoutMs);
    // A source that loaded before the listener was attached.
    if (player.status === 'readyToPlay' || player.status === 'error') {
      finish(player.status === 'error' ? null : player.duration * MS_PER_SECOND || null);
    }
  });
}
