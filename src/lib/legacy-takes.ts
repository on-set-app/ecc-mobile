// =============================================================================
// Legacy takes — the recorded self-tape takes old builds left on the device.
// -----------------------------------------------------------------------------
// Round-3 builds kept every recorded take under {documentDirectory}/takes
// until the talent sent one. Self-tapes were removed (2026-12-18), so nothing
// reads or cleans that folder any more. It is deleted once at app start (off
// the first frame) and on sign-out. This is housekeeping: it never throws.
// The file-system call is injected so the decision can be tested under Jest;
// legacy-takes-device.ts binds it to expo-file-system.
// =============================================================================

/** The folder under the document directory the old take store used. */
export const LEGACY_TAKES_DIR_NAME = 'takes';

/** The part of an expo-file-system Directory this needs. */
export interface LegacyTakesDir {
  readonly exists: boolean;
  delete(): void;
}

/**
 * Deletes the legacy takes folder if it is there. Returns true when it was
 * deleted, false when there was nothing to delete or the delete failed.
 */
export function removeLegacyTakes(openDir: () => LegacyTakesDir): boolean {
  try {
    const dir = openDir();
    if (!dir.exists) return false;
    dir.delete();
    return true;
  } catch {
    // Best-effort: a folder that cannot be deleted now is tried next launch.
    return false;
  }
}
