import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { applyRtlForLocale, type AppLocale } from '@/src/i18n';

export default function HomeScreen() {
  const { t, i18n } = useTranslation();
  const [locale, setLocale] = useState<AppLocale>(i18n.language === 'en' ? 'en' : 'ar');

  const toggleLanguage = () => {
    const next: AppLocale = locale === 'ar' ? 'en' : 'ar';
    i18n.changeLanguage(next);
    applyRtlForLocale(next);
    setLocale(next);
  };

  return (
    <ThemedView style={styles.container}>
      <View style={styles.content}>
        <ThemedText type="title" style={styles.title}>
          {t('welcome')}
        </ThemedText>
        <ThemedText style={styles.tagline}>{t('tagline')}</ThemedText>

        <Pressable onPress={toggleLanguage} style={styles.languageToggle}>
          <ThemedText type="defaultSemiBold">{t('toggleLanguage')}</ThemedText>
        </Pressable>

        <ThemedText style={styles.debug}>
          locale: {locale} · direction: {locale === 'ar' ? 'RTL' : 'LTR'}
        </ThemedText>
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  content: {
    alignItems: 'center',
    gap: 16,
  },
  title: {
    textAlign: 'center',
  },
  tagline: {
    textAlign: 'center',
    opacity: 0.8,
  },
  languageToggle: {
    marginTop: 24,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#888',
  },
  debug: {
    marginTop: 32,
    fontSize: 12,
    opacity: 0.5,
  },
});
