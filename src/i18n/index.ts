import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import * as Localization from 'expo-localization';
import { I18nManager } from 'react-native';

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

export function applyRtlForLocale(locale: AppLocale): void {
  const shouldBeRtl = isRtlLocale(locale);
  if (I18nManager.isRTL !== shouldBeRtl) {
    I18nManager.allowRTL(shouldBeRtl);
    I18nManager.forceRTL(shouldBeRtl);
  }
}

applyRtlForLocale(initialLocale);

export default i18n;
