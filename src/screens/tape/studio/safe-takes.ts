import { listTakes, type Take } from '@/src/lib/take-store';

// =============================================================================
// readTakesSafely — the local take store, read without crashing a render.
// -----------------------------------------------------------------------------
// The take store sits on expo-file-system, which has no backing store on web
// (File/Directory throw "validatePath is not a function"). Screens read it
// during render (initial state of the review screen, the take counter in the
// studio), so an unguarded read takes the whole route down. No local takes
// is the honest answer when the store cannot be read.
// =============================================================================

export function readTakesSafely(tapeRequestId: string): Take[] {
  try {
    return listTakes(tapeRequestId);
  } catch {
    return [];
  }
}
