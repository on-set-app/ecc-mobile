// =============================================================================
// "The notification counts may have changed": one signal, sent by the calls
// that change them (answering an offer or an invitation, applying, reading a
// chat, the producer's applicants reaching the screen), so the tab bar and
// the in-page counts read again at once instead of on the next tab change.
// src/store/badges.ts listens. Pure: no React, no API.
// =============================================================================

type Listener = () => void;

const listeners = new Set<Listener>();

/** Listen for "the counts may have changed". Returns the unsubscribe. */
export function subscribeBadgesChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Tell the counts to read again. A listener that throws does not stop the rest. */
export function notifyBadgesChanged(): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener();
    } catch {
      // A refresh failing is the store's concern.
    }
  }
}

/** Pass a call's answer through, telling the counts to read again once it lands. */
export function thenBadgesChanged<T>(request: Promise<T>): Promise<T> {
  return request.then((value) => {
    notifyBadgesChanged();
    return value;
  });
}
