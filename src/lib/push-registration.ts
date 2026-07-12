import Constants from 'expo-constants';
import { Platform } from 'react-native';

import {
  type DeviceBuildType,
  DeviceBuildTypes,
  type DevicePlatform,
  DevicePlatforms,
} from '../shared/enums';

import { registerPushToken } from './device-client';

// =============================================================================
// Push registration helper — Sprint 7.
// -----------------------------------------------------------------------------
// Idempotent: ask for permission (if not already determined), fetch the
// Expo push token for this device, send to the backend. Silent on failure
// — push is best-effort, the user can still use the app.
//
// Expo Go SDK 53+ removed remote-push support; importing `expo-notifications`
// at module load time throws inside Expo Go. To avoid breaking the Metro
// bundle for everyone running Expo Go, the module is required *lazily*
// inside the gated functions below — never reached when the runtime is
// `storeClient` (Expo Go). Dev-client / standalone / production builds
// import normally and behave as before.
// =============================================================================

// Default to "treat as Expo Go" if the env can't be detected — safer to
// skip push than to crash module load. Expo Go SDK 53+ throws on import
// of expo-notifications, and any unhandled throw at module-init time
// blocks _layout.tsx evaluation and yields a blank screen.
const IS_EXPO_GO =
  Constants.executionEnvironment === 'storeClient' ||
  Constants.executionEnvironment == null;

type NotificationsModule = typeof import('expo-notifications');
let cachedNotifications: NotificationsModule | null = null;

/**
 * Lazy + defensive loader. require() inside the function body means Metro
 * only evaluates expo-notifications when this is called. The try/catch
 * swallows the SDK 53+ "removed from Expo Go" throw so a misdetected
 * runtime never crashes the app.
 */
function loadNotifications(): NotificationsModule | null {
  if (cachedNotifications) return cachedNotifications;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedNotifications = require('expo-notifications') as NotificationsModule;
    return cachedNotifications;
  } catch {
    return null;
  }
}

if (!IS_EXPO_GO) {
  const Notifications = loadNotifications();
  if (Notifications) {
    try {
      Notifications.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldShowBanner: true,
          shouldShowList: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
        }),
      });
    } catch {
      // Silent — running without a foreground notification handler is
      // acceptable; the app still functions without push.
    }
  }
}

function detectPlatform(): DevicePlatform {
  if (Platform.OS === 'ios') return DevicePlatforms.IOS;
  if (Platform.OS === 'android') return DevicePlatforms.ANDROID;
  return DevicePlatforms.WEB;
}

function detectBuildType(): DeviceBuildType {
  // Expo Go reports `executionEnvironment === 'storeClient'`; standalone
  // EAS / dev-client / production builds report 'standalone' or 'bare'.
  // Anything that isn't Expo Go is treated as standalone.
  return IS_EXPO_GO ? DeviceBuildTypes.ExpoGo : DeviceBuildTypes.Standalone;
}

/**
 * Ensure the device is registered for push. Returns the registered token
 * on success, null otherwise (Expo Go, permission denied, no project id,
 * or any thrown error).
 *
 * In Expo Go (SDK 53+) push registration is a no-op — the token API was
 * removed from Expo Go and a dev build is required. We early-return
 * silently so callers can fire-and-forget without sniffing the runtime.
 */
export async function ensurePushRegistration(): Promise<string | null> {
  if (IS_EXPO_GO) {
    return null;
  }
  try {
    const Notifications = loadNotifications();
    if (!Notifications) return null;
    const existing = await Notifications.getPermissionsAsync();
    let granted = existing.granted;

    if (
      !granted &&
      existing.canAskAgain !== false &&
      existing.status !== 'denied'
    ) {
      const requested = await Notifications.requestPermissionsAsync();
      granted = requested.granted;
    }
    if (!granted) {
      return null;
    }

    // Android requires a notification channel to be configured before
    // tokens deliver actual sounds/banners. Set it up once with our
    // brand-default sound + the cinematic gold light.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Casting updates',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 220, 100, 220],
        lightColor: '#D4A552',
      });
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ??
      // @ts-expect-error legacy field, retained for older clients
      Constants.manifest?.extra?.eas?.projectId;
    const tokenResponse = await Notifications.getExpoPushTokenAsync(
      projectId ? { projectId } : undefined,
    );
    const token = tokenResponse.data;
    if (!token) return null;

    await registerPushToken({
      token,
      platform: detectPlatform(),
      buildType: detectBuildType(),
    });

    return token;
  } catch {
    // Silent fail — the user can still use the app without push.
    return null;
  }
}
