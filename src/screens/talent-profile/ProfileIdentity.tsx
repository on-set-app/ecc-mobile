import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Tag, Text, VerifiedMark } from '@/src/design/components';
import { PinGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { toLocaleChoice } from '@/src/i18n/direction';
import { isolate } from '@/src/lib/bidi';
import { formatMonthYear } from '@/src/lib/date-format';
import { locationLabel } from '@/src/lib/location-labels';
import { photosFromDate, shownAge, typeLine, type HeroPhoto } from '@/src/lib/profile-view-model';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { categoryLabel } from './profile-words';

// =============================================================================
// ProfileIdentity — under the hero: "Omar Hassan, 26" with the green check
// (an ID check only; DESIGN.md "verification is a check next to the name"),
// the type line, the place, and "Photos from Nov 2026".
// The work-status pill of the boards (Open to work / Busy until… / Not
// looking) joins the place row when the contract's availabilityStatus lands;
// nothing stands in for it before then.
// =============================================================================

const PIN_SIZE = 18;

interface Props {
  readonly profile: TalentPublicView;
  readonly photos: readonly HeroPhoto[];
}

export function ProfileIdentity({ profile, photos }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const age = shownAge(profile);
  const types = typeLine(profile.categories, (category) => categoryLabel(t, category));
  const place = locationLabel(profile.city, profile.governorate, lang);
  const photosFrom = photosFromDate(photos);

  return (
    <View style={{ gap: space[1] + 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <Text variant="title1" accessibilityRole="header" style={{ flexShrink: 1 }}>
          {age !== null
            ? t('profile.nameAge', { name: isolate(profile.displayName), age })
            : profile.displayName}
        </Text>
        {/* Phase 6: only an ID check earns the mark; `verified` does not. */}
        {profile.idVerifiedAt ? <VerifiedMark size={24} /> : null}
      </View>
      {profile.foundingTalent ? (
        <Tag label={t('referral.foundingTalent')} alignSelf="flex-start" />
      ) : null}
      {types.length > 0 ? (
        <Text variant="headline" tone="secondary">
          {types}
        </Text>
      ) : null}
      {place.length > 0 ? (
        <View
          accessible
          accessibilityLabel={place}
          style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] + 2, marginTop: space[1] }}
        >
          <PinGlyph size={PIN_SIZE} color={theme.text.secondary} />
          <Text variant="callout" tone="secondary" style={{ flexShrink: 1 }}>
            {place}
          </Text>
        </View>
      ) : null}
      {photosFrom !== null ? (
        <Text variant="footnote" tone="secondary">
          {t('profile.photosFrom', { month: formatMonthYear(photosFrom, lang) })}
        </Text>
      ) : null}
    </View>
  );
}
