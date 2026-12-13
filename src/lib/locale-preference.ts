import AsyncStorage from '@react-native-async-storage/async-storage';

// =============================================================================
// Locale preference (QA 2026-11-02).
// -----------------------------------------------------------------------------
// The language the user picked used to live only in i18next's memory, so
// every start (and the reload that follows an RTL flip) fell back to the
// device language — and `app/_layout.tsx` then PATCHed that device language
// to `/me/locale` on every start, overwriting the user's choice server-side.
//
// Two keys:
//   - STORED: the user's explicit choice; wins over the device language.
//   - SYNCED: the locale last PATCHed to the server for the signed-in
//     user. The app only PATCHes when the current locale differs from it
//     (first run, or an explicit change). Cleared on sign-out so the next
//     account on this device gets synced too.
// =============================================================================

export type LocaleChoice = 'ar' | 'en';

export const LOCALE_STORAGE_KEYS = {
  STORED: 'ecc.locale.v1',
  SYNCED: 'ecc.locale.synced.v1',
} as const satisfies Record<string, string>;

export function isLocaleChoice(value: unknown): value is LocaleChoice {
  return value === 'ar' || value === 'en';
}

/**
 * Stored choice first. With none (first launch) the app follows the phone:
 * English when the phone's language is English, Arabic otherwise (owner
 * decision 2026-12-12). `deviceLanguage` is expo-localization's
 * `languageCode` ("en"); a full tag ("en-GB", "EN_us") is read the same way.
 */
export function resolveInitialLocale(
  stored: LocaleChoice | null,
  deviceLanguage: string | null | undefined,
): LocaleChoice {
  if (stored) return stored;
  const primary = deviceLanguage?.trim().toLowerCase().split(/[-_]/)[0];
  return primary === 'en' ? 'en' : 'ar';
}

async function read(key: string): Promise<LocaleChoice | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return isLocaleChoice(raw) ? raw : null;
  } catch {
    return null;
  }
}

async function write(key: string, locale: LocaleChoice): Promise<void> {
  try {
    await AsyncStorage.setItem(key, locale);
  } catch {
    // Best-effort: the in-memory language is already applied.
  }
}

export function getStoredLocale(): Promise<LocaleChoice | null> {
  return read(LOCALE_STORAGE_KEYS.STORED);
}

export function setStoredLocale(locale: LocaleChoice): Promise<void> {
  return write(LOCALE_STORAGE_KEYS.STORED, locale);
}

export function getSyncedLocale(): Promise<LocaleChoice | null> {
  return read(LOCALE_STORAGE_KEYS.SYNCED);
}

export function setSyncedLocale(locale: LocaleChoice): Promise<void> {
  return write(LOCALE_STORAGE_KEYS.SYNCED, locale);
}

export async function clearSyncedLocale(): Promise<void> {
  try {
    await AsyncStorage.removeItem(LOCALE_STORAGE_KEYS.SYNCED);
  } catch {
    // Worst case the next account skips one sync; the next change fixes it.
  }
}

export function shouldSyncLocale(current: LocaleChoice, synced: LocaleChoice | null): boolean {
  return current !== synced;
}
