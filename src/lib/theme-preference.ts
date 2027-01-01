import AsyncStorage from '@react-native-async-storage/async-storage';

// =============================================================================
// Theme preference — user override for the app color scheme.
// -----------------------------------------------------------------------------
// 'system' (default) follows the OS appearance via useColorScheme();
// 'light' / 'dark' pin the app to that scheme regardless of the OS.
// Persisted locally only — appearance is a device-level preference, so it
// deliberately does not sync to the backend (unlike locale).
// =============================================================================

export const THEME_PREFERENCE_STORAGE_KEY = 'ecc.themePref.v1';

export const THEME_PREFERENCES = {
  SYSTEM: 'system',
  LIGHT: 'light',
  DARK: 'dark',
} as const satisfies Record<string, string>;

export type ThemePreference = (typeof THEME_PREFERENCES)[keyof typeof THEME_PREFERENCES];

export function isThemePreference(value: unknown): value is ThemePreference {
  return (
    typeof value === 'string' &&
    (Object.values(THEME_PREFERENCES) as string[]).includes(value)
  );
}

/**
 * Read the persisted preference. Unknown/corrupt/missing values resolve to
 * 'system' so a bad AsyncStorage row can never wedge the app into one scheme.
 */
export async function getThemePreference(): Promise<ThemePreference> {
  try {
    const raw = await AsyncStorage.getItem(THEME_PREFERENCE_STORAGE_KEY);
    return isThemePreference(raw) ? raw : THEME_PREFERENCES.SYSTEM;
  } catch {
    return THEME_PREFERENCES.SYSTEM;
  }
}

/**
 * Persist the preference. Best-effort — a storage failure still leaves the
 * in-memory preference applied for the current session.
 */
export async function setThemePreference(preference: ThemePreference): Promise<void> {
  try {
    await AsyncStorage.setItem(THEME_PREFERENCE_STORAGE_KEY, preference);
  } catch {
    // Swallow: persistence is a nice-to-have; the provider state already updated.
  }
}

/**
 * What the native windows are told (iOS, React Native's
 * Appearance.setColorScheme → each window's overrideUserInterfaceStyle), so
 * the system's own surfaces follow the app's choice: the Liquid Glass tab
 * bar, the navigation bar, menus, confirmation dialogs and the keyboard.
 * Without it they follow the phone's setting while the app draws the other
 * scheme (a light app on a dark phone got a dark tab bar). 'system' clears
 * the override. Android is left alone (null): its bars take the app's colours
 * directly, and changing the night mode there can recreate the activity.
 */
export function nativeColorSchemeOverride(
  platform: string,
  preference: ThemePreference,
): 'light' | 'dark' | 'unspecified' | null {
  if (platform !== 'ios') return null;
  return preference === THEME_PREFERENCES.SYSTEM ? 'unspecified' : preference;
}
