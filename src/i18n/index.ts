import * as Localization from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager, Platform } from 'react-native';

import { setNativeLayoutDirection } from '../../modules/layout-direction';
import { registerApiErrorCopyLocale } from '../lib/api-error-copy';
import {
  getStoredLocale,
  resolveInitialLocale,
  setStoredLocale,
  type LocaleChoice,
} from '../lib/locale-preference';

import { directionForLocale } from './direction';
import ar from './locales/ar.json';
import en from './locales/en.json';
import { ensureNativeLtrBaseline } from './native-baseline';

export type AppLocale = LocaleChoice;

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

// =============================================================================
// Switching language — instant, no reload (production round 2, decision 10).
// -----------------------------------------------------------------------------
// Layout direction is driven from JS: LayoutDirectionProvider puts a
// `direction` style on the root view and hands the same value to the
// navigation stack, both derived from `i18n.language`. Changing the language
// therefore re-lays the running tree out in place. React Native's native RTL
// flag stays left-to-right (see native-baseline.ts). What lives outside the
// React tree is applied here: the web document's dir/lang, and on iOS the
// UIKit layout-direction trait (native back chevron, system menus).
// =============================================================================

function applyWebDocumentDirection(locale: AppLocale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.dir = directionForLocale(locale);
  document.documentElement.lang = locale;
}

function applyDirectionOutsideReact(locale: AppLocale): void {
  if (Platform.OS === 'web') {
    applyWebDocumentDirection(locale);
    return;
  }
  void setNativeLayoutDirection(directionForLocale(locale));
}

/**
 * Read the persisted language choice at start-up and apply it. Awaited by the
 * root layout before the splash screen hides. Also settles React Native's
 * native RTL flags left-to-right once (no reload needed; see
 * native-baseline.ts).
 */
export async function hydrateLocale(): Promise<void> {
  const [stored] = await Promise.all([
    getStoredLocale(),
    Platform.OS === 'web' ? Promise.resolve(false) : ensureNativeLtrBaseline(I18nManager),
  ]);
  const locale = resolveInitialLocale(stored, deviceLanguage);
  if (i18n.language !== locale) await i18n.changeLanguage(locale);
  applyDirectionOutsideReact(locale);
}

/**
 * The user's explicit language switch. Applies at once — text, layout
 * direction, navigation direction — and persists the choice. The root layout
 * syncs it to `/me/locale`.
 */
export async function setAppLocale(locale: AppLocale): Promise<void> {
  if (i18n.language !== locale) await i18n.changeLanguage(locale);
  applyDirectionOutsideReact(locale);
  await setStoredLocale(locale);
}

// Web only: set `dir` before the first paint. Native waits for
// `hydrateLocale()` — applying the device direction here would undo the
// user's stored choice for a frame on every cold start.
if (Platform.OS === 'web') applyWebDocumentDirection(initialLocale);

export default i18n;
