// =============================================================================
// "Notifications changed elsewhere": the bell and the notifications list.
// -----------------------------------------------------------------------------
// The app keeps no shared cache of the notifications list: the list screen
// and each header bell read the server themselves, on focus. Some read marks
// happen away from both of them: a tapped push marks its row read in the
// background (src/lib/notification-sync.ts), and reading a chat makes the
// server mark that chat's own notifications read. This is the one signal
// those places send, so a bell or a list that is on screen reads again at
// once instead of waiting for its next focus or poll.
// =============================================================================

type Listener = () => void;

const listeners = new Set<Listener>();

/** Listen for "the notifications or their unread count may have changed". Returns the unsubscribe. */
export function subscribeNotificationsChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tell every mounted bell and list to read again. A listener that throws does not stop the rest. */
export function notifyNotificationsChanged(): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener();
    } catch {
      // A screen's refresh failing is that screen's concern.
    }
  }
}
