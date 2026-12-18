// =============================================================================
// "Bookings changed elsewhere" — simplification step 2 (blocking after a
// booking).
// -----------------------------------------------------------------------------
// A block cancels the talent's upcoming bookings with that producer, closes
// the chats and declines what was pending. The home (hub), the bookings
// lists and the inbox each re-read on focus, but the tabs stay mounted
// behind the screen the block happened on. This is the one signal those
// screens listen to, so they re-read straight away instead of showing the
// cancelled booking or the open chat until they are next focused.
// =============================================================================

type Listener = () => void;

const listeners = new Set<Listener>();

/** Listen for "bookings, threads and the hub may have changed". Returns the unsubscribe. */
export function subscribeBookingDataChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tell every mounted list to re-read. A listener that throws does not stop the rest. */
export function notifyBookingDataChanged(): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener();
    } catch {
      // A screen's refresh failing is that screen's concern.
    }
  }
}
