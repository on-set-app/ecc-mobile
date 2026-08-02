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
