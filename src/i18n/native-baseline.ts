import AsyncStorage from '@react-native-async-storage/async-storage';

// =============================================================================
// Native left-to-right baseline (production round 2, decision 10).
// -----------------------------------------------------------------------------
// Earlier builds flipped React Native's native RTL flag (I18nManager
// forceRTL/allowRTL) for Arabic and reloaded the bundle. Those flags persist
// natively (NSUserDefaults / SharedPreferences), and expo-localization turns
// allowRTL on for a fresh install, so a device in Arabic starts the native
// surface right-to-left. Direction is now driven from JS instead, so native
// must stay left-to-right: otherwise third-party code that reads
// I18nManager.isRTL disagrees with the screen, and an English user on an
// Arabic phone would get a right-to-left native root.
//
// The flags only take effect on the next launch, and that is fine — no
// reload is needed for this run either: the JS root `direction` overrides
// the native root for the whole tree, and app styles use start/end, so the
// left/right swap Fabric applies under a native RTL surface changes nothing.
//
// Runs at start-up (before the splash hides). It repeats only when native
// still reports RTL (an old build re-forced it), so it is self-healing and
// otherwise a no-op after the first run.
// =============================================================================

export const NATIVE_BASELINE_STORAGE_KEY = 'ecc.layout.native-ltr.v1';

/** Value stored once the native flags have been reset. */
export const NATIVE_BASELINE_DONE = 'done';

/** The slice of React Native's I18nManager this needs. */
export interface NativeDirectionFlags {
  readonly isRTL: boolean;
  allowRTL(allow: boolean): void;
  forceRTL(force: boolean): void;
}

async function readMarker(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(NATIVE_BASELINE_STORAGE_KEY);
  } catch {
    // Unreadable storage: treat as not done; resetting the flags is harmless.
    return null;
  }
}

async function writeMarker(): Promise<void> {
  try {
    await AsyncStorage.setItem(NATIVE_BASELINE_STORAGE_KEY, NATIVE_BASELINE_DONE);
  } catch {
    // Not recorded: the next start resets the (already reset) flags again.
  }
}

/**
 * Make native React Native left-to-right for good. Returns whether the
 * native flags were written on this call. Never throws: it runs beside the
 * stored-language read at start-up, and a native failure must not keep the
 * user's language from being applied (the JS direction does not need it).
 */
export async function ensureNativeLtrBaseline(native: NativeDirectionFlags): Promise<boolean> {
  const marker = await readMarker();
  if (marker === NATIVE_BASELINE_DONE && !native.isRTL) return false;
  try {
    native.allowRTL(false);
    native.forceRTL(false);
  } catch {
    // Not recorded, so the next start tries again.
    return false;
  }
  await writeMarker();
  return true;
}
