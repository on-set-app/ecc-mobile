import * as Localization from 'expo-localization';
import * as Updates from 'expo-updates';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { DevSettings, I18nManager } from 'react-native';

import ar from './locales/ar.json';
import en from './locales/en.json';

export type AppLocale = 'ar' | 'en';

const deviceLanguage = Localization.getLocales()[0]?.languageCode ?? 'ar';
const initialLocale: AppLocale = deviceLanguage === 'en' ? 'en' : 'ar';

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

// Apply once at module load. The initial locale matches device preference,
// so on first install the user sees a correctly-oriented app from frame 0.
applyRtlForLocale(initialLocale);

export default i18n;
