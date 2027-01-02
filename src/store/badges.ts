import { useSyncExternalStore } from 'react';

import { subscribeBadgesChanged } from '../lib/badge-events';
import { createBadgesStore, type Badges, type BadgesSeenTab } from '../lib/badges';
import { getMyBadges, markBadgesSeen } from '../lib/badges-client';
import { subscribeNotificationsChanged } from '../lib/notification-events';

// =============================================================================
// Notification counts on the tab bar and in the pages (GET /v1/me/badges).
// The rules are in src/lib/badges.ts. No poll of its own; it reads again:
//   sign-in, app start signed in, back to the app
//                          useAppBadgeSync (src/lib/use-app-badge-sync.ts)
//   a tab change, the tabs shown again after a pushed screen
//                          app/(tabs)/_layout.tsx
//   the header bell's minute poll, a read mark elsewhere (a tapped push)
//                          useNotificationBell, notification-events
//   a chat read, mark all read, an offer or invitation answered, applying,
//   the producer's applicants reaching the screen
//                          the clients' calls, through badge-events
//   the invitations list opened
//                          markBadgesSeenForTab({ tab: 'roles' })
//   sign-out              clearBadges()
// An older server without the route: no badges, no error (src/lib/badges.ts).
// =============================================================================

const store = createBadgesStore({ fetchBadges: getMyBadges, postSeen: markBadgesSeen });

let stopListening: (() => void) | null = null;

/** Read the counts (shared for a few seconds unless forced). Never rejects. */
export function refreshBadges(options?: { force?: boolean }): Promise<void> {
  return store.refresh(options);
}

/** A list was opened: the server clears its count and answers the rest. Never rejects. */
export function markBadgesSeenForTab(input: BadgesSeenTab): Promise<void> {
  return store.markSeen(input);
}

/** Signed in: read now, and again whenever a call or a read mark changes them. */
export function startBadges(): void {
  void store.refresh({ force: true });
  if (stopListening) return;
  const offChanged = subscribeBadgesChanged(() => void store.refresh({ force: true }));
  // A chat read signals both; this one shares the read already on its way.
  const offNotifications = subscribeNotificationsChanged(() => void store.refresh());
  stopListening = () => {
    offChanged();
    offNotifications();
  };
}

/** Signed out: nothing shows for the next person at this device. */
export function clearBadges(): void {
  stopListening?.();
  stopListening = null;
  store.clear();
}

/** The counts as they are now; all zero or null until the server answers. */
export function useBadges(): Badges {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}
