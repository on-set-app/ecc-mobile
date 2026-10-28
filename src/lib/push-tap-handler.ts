import Constants from 'expo-constants';
import { useEffect } from 'react';

import type { useRouter } from 'expo-router';

type Router = ReturnType<typeof useRouter>;

// =============================================================================
// Push tap handler — Sprint 7.
// -----------------------------------------------------------------------------
// When the user taps a push notification (foreground or background), Expo
// fires `addNotificationResponseReceivedListener`. We pull the
// `actionRoute` out of the data payload (set server-side by the
// notification listener via PushService) and deep-link via expo-router.
//
// Foreground notification arrivals are handled by the OS banner already
// (configured in push-registration.ts via setNotificationHandler) — no
// extra in-app banner needed since iOS/Android render their own.
//
// Cold-start: when the app is killed and the user taps a push,
// expo-notifications buffers it; we route after the first frame.
//
// Expo Go SDK 53+ removed remote-push support; importing
// `expo-notifications` at module load throws inside Expo Go. The require
// is therefore deferred to the runtime branch where IS_EXPO_GO is false.
// =============================================================================

// Treat as Expo Go if env can't be detected — safer to skip push than crash.
const IS_EXPO_GO =
  Constants.executionEnvironment === 'storeClient' ||
  Constants.executionEnvironment == null;

interface NotificationData {
  actionRoute?: string | null;
  subjectId?: string | null;
  subjectType?: string | null;
}

/**
 * Hook: subscribe to notification taps + handle the cold-start case.
 * Drop into `_layout.tsx` once at the root. Self-cleanup on unmount.
 *
 * No-op in Expo Go (push isn't available there since SDK 53).
 */
export function usePushTapHandler(router: Router): void {
  useEffect(() => {
    if (IS_EXPO_GO) return;
    let Notifications: typeof import('expo-notifications') | null = null;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      Notifications = require('expo-notifications') as typeof import('expo-notifications');
    } catch {
      // expo-notifications throws on import in Expo Go SDK 53+. If
      // IS_EXPO_GO misdetected, swallow and skip — push is best-effort.
      return;
    }

    let coldStartHandled = false;
    (async () => {
      try {
        const last = await Notifications.getLastNotificationResponseAsync();
        if (last && !coldStartHandled) {
          coldStartHandled = true;
          handleTap(router, last);
        }
      } catch {
        // Silent — push delivery is best-effort
      }
    })();

    const subscription = Notifications.addNotificationResponseReceivedListener(
      (response) => {
        handleTap(router, response);
      },
    );

    return () => subscription.remove();
  }, [router]);
}

function handleTap(
  router: Router,
  response: import('expo-notifications').NotificationResponse,
): void {
  const data = response.notification.request.content.data as
    | NotificationData
    | undefined;
  const route = data?.actionRoute;
  if (typeof route === 'string' && route.length > 0) {
    try {
      router.push(route as never);
    } catch {
      // Route may not be valid in current navigation state (e.g. deep
      // link to a thread the user no longer has access to). Silent fail
      // — push is best-effort UX, the user still has the bell row.
    }
  }
}
