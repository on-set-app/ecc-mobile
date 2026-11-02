import * as Localization from 'expo-localization';
import * as Updates from 'expo-updates';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DevSettings, I18nManager, Platform } from 'react-native';

import { registerApiErrorCopyLocale } from '../lib/api-error-copy';
import {
  getStoredLocale,
  resolveInitialLocale,
  setStoredLocale,
} from '../lib/locale-preference';

import ar from './locales/ar.json';
import en from './locales/en.json';

export type AppLocale = 'ar' | 'en';

const deviceLanguage = Localization.getLocales()[0]?.languageCode ?? undefined;
// Device language until `hydrateLocale()` has read the stored choice (the
// splash screen is held until then, so nothing renders in the wrong one).
const initialLocale: AppLocale = resolveInitialLocale(null, deviceLanguage);

i18n.use(initReactI18next).init({
  resources: {
    ar: { translation: ar },
    en: { translation: en },
  },
  lng: initialLocale,
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
  compatibilityJSON: 'v4',
});

registerApiErrorCopyLocale(() => i18n.language);

export function isRtlLocale(locale: AppLocale): boolean {
  return locale === 'ar';
}

/**
 * Toggle the system layout direction to match `locale`. Returns `true` when
 * the bridge-level direction was actually changed (so the caller knows a
 * reload is required to materialise the flip in the Yoga layout tree).
 *
 * `forceRTL` only changes a static module flag — Yoga has already laid out
 * the running tree using the previous direction. Without a reload, text
 * content updates but flex/margin/padding stay LTR. We trigger the reload
 * via expo-updates in production and DevSettings in dev.
 */
export function applyRtlForLocale(locale: AppLocale): boolean {
  const shouldBeRtl = isRtlLocale(locale);
  if (Platform.OS === 'web') {
    // react-native-web lays out from the document's `dir`, not from
    // I18nManager — set it directly; no reload is needed on web.
    applyWebDocumentDirection(locale);
    return false;
  }
  if (I18nManager.isRTL === shouldBeRtl) return false;
  I18nManager.allowRTL(shouldBeRtl);
  I18nManager.forceRTL(shouldBeRtl);
  return true;
}

/**
 * Apply RTL for `locale` and, if the direction actually flipped, schedule a
 * JS bundle reload so the new direction takes effect in the running app.
 * Safe to call in both Expo Go (dev) and production builds.
 */
export async function applyRtlAndMaybeReload(locale: AppLocale): Promise<void> {
  const flipped = applyRtlForLocale(locale);
  if (!flipped) return;
  // expo-updates: works in production builds and dev clients; in Expo Go it
  // gracefully no-ops with a warning. DevSettings.reload is the dev-mode
  // fallback that always works in Expo Go but is unavailable in release.
  try {
    await Updates.reloadAsync();
  } catch {
    if (typeof DevSettings?.reload === 'function') {
      DevSettings.reload();
    }
  }
}

function applyWebDocumentDirection(locale: AppLocale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dir = isRtlLocale(locale) ? 'rtl' : 'ltr';
  document.documentElement.lang = locale;
}

/**
 * Whether the running layout is right-to-left. Native reads the bridge
 * flag; web reads the current language, because react-native-web's
 * I18nManager is a stub that always says LTR while the document is RTL.
 */
export function isLayoutRtl(): boolean {
  if (Platform.OS === 'web') return isRtlLocale(i18n.language === 'en' ? 'en' : 'ar');
  return I18nManager.isRTL;
}

/**
 * Read the persisted language choice at start-up and apply it (language +
 * direction). Awaited by the root layout before the splash screen hides.
 * If the direction has to flip, the bundle reloads once.
 */
export async function hydrateLocale(): Promise<void> {
  const locale = resolveInitialLocale(await getStoredLocale(), deviceLanguage);
  if (i18n.language !== locale) await i18n.changeLanguage(locale);
  await applyRtlAndMaybeReload(locale);
}

/**
 * The user's explicit language switch: persist it, apply it, and reload if
 * the direction flipped. The root layout syncs it to `/me/locale`.
 */
export async function setAppLocale(locale: AppLocale): Promise<void> {
  const previous: AppLocale = i18n.language === 'en' ? 'en' : 'ar';
  await setStoredLocale(locale);
  await i18n.changeLanguage(locale);
  await applyRtlAndMaybeReload(locale);
  // Web never needs the native reload, but direction-dependent values
  // computed at module load (screen animations, isLayoutRtl callers) do.
  if (Platform.OS === 'web' && previous !== locale && typeof window !== 'undefined') {
    window.location.reload();
  }
}

// Web only: set `dir` before the first paint. Native waits for
// `hydrateLocale()` — flipping here to the device direction would undo the
// user's stored choice on every cold start.
if (Platform.OS === 'web') applyWebDocumentDirection(initialLocale);

export default i18n;
