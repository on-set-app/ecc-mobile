import { useTranslation } from 'react-i18next';

import { locationLabel } from '@/src/lib/location-labels';
import { languageLabel } from '@/src/shared/taxonomy/languages';
import { View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// CompCardStats — the model comp-card "stats strip" directly under the
// hero: age · languages · governorate · open-to-travel. Pure display;
// empty stats simply don't render. Each stat is a quiet label-over-value
// cell so a casting director can scan the essentials in one sweep without
// reading prose.
//
// Height deliberately lives in SpecGrid, immediately below, and not here —
// it used to render in both, so every talent's comp card printed
// "HEIGHT 168 cm" twice. SpecGrid keeps it because that is where it pairs
// with weight and the rest of the physical spec.
// =============================================================================

interface Stat {
  readonly key: string;
  readonly label: string;
  readonly value: string;
}

export function CompCardStats({ profile }: { profile: TalentPublicView }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme();

  const stats: Stat[] = [];
  const ageValue = profile.age !== null ? String(profile.age) : profile.ageBucket;
  if (ageValue) {
    stats.push({
      key: 'age',
      label: t('profile.stats.age', { defaultValue: 'Age' }),
      value: ageValue,
    });
  }
  if (profile.languages.length > 0) {
    stats.push({
      key: 'languages',
      label: t('profile.stats.languages', { defaultValue: 'Languages' }),
      value: profile.languages
        .slice(0, 3)
        .map((l) => languageLabel(l, lang))
        .join(' · '),
    });
  }
  stats.push({
    key: 'location',
    label: t('profile.stats.location', { defaultValue: 'Based in' }),
    // T-07: signup stores city as '', and `??` only falls back on nullish
    // — so the empty string won and "BASED IN" was blank for every talent
    // created through the funnel. `locationLabel` treats blank as absent.
    value: locationLabel(profile.city, profile.governorate, lang),
  });
  if (profile.openToTravel) {
    stats.push({
      key: 'travel',
      label: t('profile.stats.travel', { defaultValue: 'Travel' }),
      value: t('profile.stats.travelYes', { defaultValue: 'Open to travel' }),
    });
  }

  if (stats.length === 0) return null;

  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginHorizontal: space[5],
        marginTop: space[4],
        borderRadius: radius.lg,
        backgroundColor: theme.surface,
        borderWidth: 1,
        borderColor: theme.border,
        paddingVertical: space[3],
        paddingHorizontal: space[2],
      }}
      accessibilityRole="summary"
    >
      {stats.map((stat) => (
        <View
          key={stat.key}
          style={{
            paddingHorizontal: space[3],
            paddingVertical: space[1],
            minWidth: '30%',
            flexGrow: 1,
          }}
        >
          <Text
            variant="caption"
            tone="tertiary"
            weight="600"
            compact
            style={{ letterSpacing: 0.8 }}
          >
            {stat.label.toUpperCase()}
          </Text>
          <Text variant="bodySm" tone="primary" weight="600" numberOfLines={1}>
            {stat.value}
          </Text>
        </View>
      ))}
    </View>
  );
}
