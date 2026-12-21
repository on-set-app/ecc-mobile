import AsyncStorage from '@react-native-async-storage/async-storage';

// =============================================================================
// Motion effects — the in-app switch in Settings (DESIGN.md, Motion).
// -----------------------------------------------------------------------------
// On by default. Off gives the same calm app as the system Reduce Motion
// setting: still backgrounds, no ripple, no screen enter animation, no
// sliding lens (src/lib/motion.ts decides). Kept on the device only, like the
// theme: it is a preference of this phone, not of the account.
//
// A small external store: hydrate once at app start, read synchronously from
// then on, and tell subscribers (useMotionEffects) when the switch changes.
// Storage failures keep the default: the switch still works for the session.
// =============================================================================

export const MOTION_EFFECTS_STORAGE_KEY = 'ecc.motionEffects.v1';

const ON = 'on';
const OFF = 'off';

/** The default when nothing (or something unreadable) is stored. */
export const MOTION_EFFECTS_DEFAULT = true;

/** Stored text to the switch's value; anything unknown is the default. */
export function parseMotionEffects(raw: string | null): boolean {
  if (raw === ON) return true;
  if (raw === OFF) return false;
  return MOTION_EFFECTS_DEFAULT;
}

let value = MOTION_EFFECTS_DEFAULT;
const listeners = new Set<() => void>();

function set(next: boolean) {
  if (next === value) return;
  value = next;
  listeners.forEach((listener) => listener());
}

/** Read the stored switch once (app start). */
export async function hydrateMotionEffects(): Promise<boolean> {
  try {
    set(parseMotionEffects(await AsyncStorage.getItem(MOTION_EFFECTS_STORAGE_KEY)));
  } catch {
    // Unreadable: keep the default.
  }
  return value;
}

/** Turn motion effects on or off: applies at once, then persists (best-effort). */
export async function setMotionEffects(on: boolean): Promise<void> {
  set(on);
  try {
    await AsyncStorage.setItem(MOTION_EFFECTS_STORAGE_KEY, on ? ON : OFF);
  } catch {
    // The in-memory value already changed; persistence is a nice-to-have.
  }
}

export function getMotionEffects(): boolean {
  return value;
}

export function subscribeMotionEffects(onChange: () => void): () => void {
  listeners.add(onChange);
  return () => {
    listeners.delete(onChange);
  };
}
