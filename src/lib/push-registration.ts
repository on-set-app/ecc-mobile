import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { color } from '../design/tokens';
import i18n from '../i18n';
import {
  ANDROID_CHANNEL_IDS,
  LEGACY_ANDROID_CHANNEL_ID,
} from '../shared/constants/notifications';
import {
  type DeviceBuildType,
  DeviceBuildTypes,
  type DevicePlatform,
  DevicePlatforms,
} from '../shared/enums';

import { registerPushToken } from './device-client';
import {
  PUSH_PRIMER_STORAGE_KEY,
  decidePushAction,
  parsePrimerState,
  recordPrimerShown,
  type PrimerState,
  type PushAction,
  type PushPermission,
} from './notification-primer';

/**
 * An Android channel's light colour is fixed at creation and cannot follow
 * the app's light/dark theme, so the light-scheme accent is the one that
 * ships. Read from the tokens rather than copied: `tokens.ts` is a leaf
 * module with no imports of its own, so this pulls in no theme machinery.
 */
const ONSET_ACCENT = color.accent.light;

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

/**
 * The three tiered channels (ON-SET Phase 8), created alongside the legacy
 * one rather than replacing it.
 *
 * Android channels are immutable once created — `setNotificationChannelAsync`
 * on an existing id is a silent no-op on every device that already has it. So
 * the legacy `'default'` channel is left exactly as it is (editing it would
 * change behaviour only on fresh installs, a divergence testing on a new
 * device could never reveal), and the new ids carry `.v1` from day one so a
 * future change to a tier can ship as `.v2` instead of being impossible.
 *
 * The backend addresses these ids in the push payload; both sides import them
 * from the mirrored constants because neither can verify the other at compile
 * time, and a typo would not throw — it would quietly deliver everything
 * through Android's fallback channel.
 *
 * SILENT exists as a channel even though the server sends it no push: a user
 * who opens Android's per-channel settings should see the same three tiers
 * the app describes, and the row for the quiet one is the one that explains
 * the other two.
 *
 * Names and descriptions are localized and re-sent on every registration.
 * Android permits those two fields to be updated on an existing channel (it
 * is importance, sound and vibration that freeze), so a talent who switches
 * the app to Arabic sees Arabic tier names in their system settings on the
 * next launch rather than whatever language they first installed in.
 *
 * `showBadge: true` (round 4, C1) is Android's default, stated on the channels
 * the server delivers through; same ids, so nothing is re-created and an
 * existing install keeps whatever the user chose in system settings. It only
 * allows the launcher's dot/count: whether a number shows is up to the
 * launcher (see app-badge.ts).
 */
async function createTieredChannels(
  Notifications: NotificationsModule,
): Promise<void> {
  const name = (tier: 'INSTANT' | 'STANDARD' | 'SILENT'): string =>
    i18n.t(`notifTiers.${tier}.name`);
  const description = (tier: 'INSTANT' | 'STANDARD' | 'SILENT'): string =>
    i18n.t(`notifTiers.${tier}.what`);

  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_IDS.INSTANT, {
    name: name('INSTANT'),
    description: description('INSTANT'),
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 220, 100, 220],
    lightColor: ONSET_ACCENT,
    showBadge: true,
  });
  await Notifications.setNotificationChannelAsync(
    ANDROID_CHANNEL_IDS.STANDARD,
    {
      name: name('STANDARD'),
      description: description('STANDARD'),
      importance: Notifications.AndroidImportance.DEFAULT,
      vibrationPattern: [0, 150],
      lightColor: ONSET_ACCENT,
      showBadge: true,
    },
  );
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_IDS.SILENT, {
    name: name('SILENT'),
    description: description('SILENT'),
    importance: Notifications.AndroidImportance.LOW,
    vibrationPattern: null,
    sound: null,
  });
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
export function ensurePushRegistration(): Promise<string | null> {
  // Callers overlap (the primer's Continue and the foreground permission
  // re-check both see the same "granted"); they share one run.
  registrationInFlight ??= registerForPush().finally(() => {
    registrationInFlight = null;
  });
  return registrationInFlight;
}

let registrationInFlight: Promise<string | null> | null = null;

async function registerForPush(): Promise<string | null> {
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
    // brand-default sound + the ON-SET accent light.
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(
        LEGACY_ANDROID_CHANNEL_ID,
        {
          name: 'Casting updates',
          importance: Notifications.AndroidImportance.HIGH,
          vibrationPattern: [0, 220, 100, 220],
          // Gold was retired in Phase 1. Existing installs keep whatever
          // colour their channel froze with — Android ignores writes to a
          // live channel's light — so this only reaches fresh installs.
          lightColor: ONSET_ACCENT,
          showBadge: true,
        },
      );
      await createTieredChannels(Notifications);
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

// =============================================================================
// Notification primer (A-16) plumbing. The decision itself is the pure
// `decidePushAction` in ./notification-primer; these read its inputs.
// =============================================================================

/** The OS permission without asking; null when the API is unavailable. */
export async function getPushPermission(): Promise<PushPermission | null> {
  if (IS_EXPO_GO || Platform.OS === 'web') return null;
  try {
    const Notifications = loadNotifications();
    if (!Notifications) return null;
    const p = await Notifications.getPermissionsAsync();
    const status = p.granted ? 'granted' : p.status === 'denied' ? 'denied' : 'undetermined';
    return { status, canAskAgain: p.canAskAgain !== false };
  } catch {
    return null;
  }
}

/**
 * Ask the OS for notification permission right now, with no explainer first.
 * For the one case where that is the right thing (round 4, C2): Android has
 * a "denied" answer but will still show its prompt. Returns the permission
 * afterwards; registering the token is the caller's next step (the
 * permission watcher does it when it sees the answer turn granted).
 */
export async function requestPushPermission(): Promise<PushPermission | null> {
  if (IS_EXPO_GO || Platform.OS === 'web') return null;
  try {
    const Notifications = loadNotifications();
    if (!Notifications) return null;
    await Notifications.requestPermissionsAsync();
  } catch {
    // Fall through: report whatever the OS says now.
  }
  return getPushPermission();
}

export async function readPrimerState(): Promise<PrimerState> {
  try {
    return parsePrimerState(await AsyncStorage.getItem(PUSH_PRIMER_STORAGE_KEY));
  } catch {
    return parsePrimerState(null);
  }
}

async function writePrimerState(state: PrimerState): Promise<void> {
  try {
    await AsyncStorage.setItem(PUSH_PRIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Best-effort: at worst the primer can show once more.
  }
}

/**
 * What to do for a signed-in user right now. Already-granted installs
 * register exactly as before; an undetermined one gets the primer at the
 * home tab. A 'show-primer' answer is recorded as a show before returning,
 * so the caller just opens the screen.
 */
export async function resolvePushAction(atHome: boolean): Promise<PushAction> {
  const [permission, primer] = await Promise.all([getPushPermission(), readPrimerState()]);
  const now = Date.now();
  const action = decidePushAction({ permission, primer, atHome, now });
  if (action === 'show-primer') await writePrimerState(recordPrimerShown(primer, now));
  return action;
}

/** "Not now": restart the snooze window from this moment. */
export async function notePrimerDismissed(): Promise<void> {
  const primer = await readPrimerState();
  await writePrimerState({ ...primer, lastShownAt: Date.now() });
}
