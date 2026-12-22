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
import {
  availabilityOf,
  photosFromDate,
  shownAge,
  typeLine,
  type AvailabilityChoice,
  type HeroPhoto,
} from '@/src/lib/profile-view-model';
import type { TalentPublicView } from '@/src/shared/dto/talent';

import { AvailabilityPill } from './AvailabilityPill';
import { categoryLabel } from './profile-words';

// =============================================================================
// ProfileIdentity — under the hero: "Omar Hassan, 26" with the green check
// (an ID check only; DESIGN.md "verification is a check next to the name"),
// the type line, the place with the work-status pill at its end (Open to
// work / Busy until… / Not looking; the owner's opens a menu), and "Photos
// from Nov 2026". A server without the status shows no pill. B7: a
// guardian-managed child's profile carries the "Guardian-managed" mark
// (while the guardian switch is on; the screen decides), never the
// guardian's name.
// =============================================================================

const PIN_SIZE = 18;

interface Props {
  readonly profile: TalentPublicView;
  readonly photos: readonly HeroPhoto[];
  /** Owner: the pill becomes the status menu and writes the choice. */
  readonly onChangeAvailability?: (choice: AvailabilityChoice) => void;
  /** B7: draw the "Guardian-managed" mark. */
  readonly guardianMark?: boolean;
}

export function ProfileIdentity({ profile, photos, onChangeAvailability, guardianMark = false }: Props) {
  const { t, i18n } = useTranslation();
  const lang = toLocaleChoice(i18n.language);
  const theme = useTheme(lang);
  const age = shownAge(profile);
  const types = typeLine(profile.categories, (category) => categoryLabel(t, category));
  const place = locationLabel(profile.city, profile.governorate, lang);
  const photosFrom = photosFromDate(photos);
  const availability = availabilityOf(profile);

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
      {guardianMark ? <Tag label={t('guardian.mark')} alignSelf="flex-start" /> : null}
      {profile.foundingTalent ? (
        <Tag label={t('referral.foundingTalent')} alignSelf="flex-start" />
      ) : null}
      {types.length > 0 ? (
        <Text variant="headline" tone="secondary">
          {types}
        </Text>
      ) : null}
      {place.length > 0 || availability !== null ? (
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: space[2],
            marginTop: space[1],
          }}
        >
          {place.length > 0 ? (
            <View
              accessible
              accessibilityLabel={place}
              style={{ flex: 1, minWidth: '45%', flexDirection: 'row', alignItems: 'center', gap: space[1] + 2 }}
            >
              <PinGlyph size={PIN_SIZE} color={theme.text.secondary} />
              <Text variant="callout" tone="secondary" style={{ flexShrink: 1 }}>
                {place}
              </Text>
            </View>
          ) : null}
          {availability !== null ? (
            <AvailabilityPill availability={availability} onChange={onChangeAvailability} />
          ) : null}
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
