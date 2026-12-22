import AsyncStorage from '@react-native-async-storage/async-storage';

// =============================================================================
// Legacy motion effects — the in-app Motion effects switch old builds stored.
// -----------------------------------------------------------------------------
// Settings no longer has a Motion effects switch: decorative motion follows
// only the system Reduce Motion setting (src/lib/motion.ts). Nothing reads
// the stored value any more, so an old "off" changes nothing; the key is
// deleted once at app start (off the first frame) as housekeeping. It never
// throws: a key that cannot be deleted now is tried next launch.
// =============================================================================

/** The AsyncStorage key the old switch was kept under. */
export const LEGACY_MOTION_EFFECTS_STORAGE_KEY = 'ecc.motionEffects.v1';

/** Deletes the old switch's stored value, best-effort. */
export async function clearLegacyMotionEffects(): Promise<void> {
  try {
    await AsyncStorage.removeItem(LEGACY_MOTION_EFFECTS_STORAGE_KEY);
  } catch {
    // Best-effort: nothing reads the key, so leaving it changes nothing.
  }
}
