import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import type { ProducerOwnView } from '@/src/shared/dto/producer';
import { AR_INTL_LOCALE } from '@/src/lib/intl-locale';

// =============================================================================
// ProducerTrustCard — what the platform checked about a producer.
// -----------------------------------------------------------------------------
// The same facts in both directions, so a producer can tell how they look
// before deciding whether to fix anything. That symmetry is the point: a
// trust surface a producer cannot inspect is one they cannot correct.
//
// `audience` picks whose side the copy speaks from. 'owner' is the producer
// looking at their own card ("What talent sees", "talent you've worked
// with"); 'viewer' is a talent reading it on a public profile or a role
// screen, where that wording describes the wrong person.
//
// paidOnTimePct is TALENT-REPORTED, not verified, and null below the minimum
// sample. The copy says both. Rendering 0% for "nobody has answered yet"
// would be a fabricated accusation.
// =============================================================================

export type TrustCardAudience = 'owner' | 'viewer';

export interface ProducerTrustCardProps {
  profile: ProducerOwnView;
  lang: 'en' | 'ar';
  audience?: TrustCardAudience;
}

function formatDate(iso: string, lang: 'en' | 'ar'): string {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? AR_INTL_LOCALE : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function ProducerTrustCard({
  profile,
  lang,
  audience = 'owner',
}: ProducerTrustCardProps) {
  const { t } = useTranslation();
  const theme = useTheme(lang);
  const isOwner = audience === 'owner';

  const rows: { key: string; label: string; value: string; muted?: boolean }[] = [];

  rows.push({
    key: 'licence',
    label: t('profile.producer.trust.licence'),
    value: profile.referenceNumber
      ? profile.verifiedAt
        ? t('profile.producer.trust.licenceChecked', {
            number: profile.referenceNumber,
            date: formatDate(profile.verifiedAt, lang),
          })
        : profile.referenceNumber
      : // Verified with no reference number on file: say it was checked
        // rather than "Not recorded", which contradicts the Verified badge
        // the same producer carries everywhere else.
        profile.verifiedAt
        ? t('profile.producer.trust.licenceCheckedNoNumber', {
            date: formatDate(profile.verifiedAt, lang),
          })
        : // QA 2026-11-02: a producer verified before verifiedAt was
          // recorded showed "Not recorded" next to their Verified badge.
          profile.verified
          ? t('profile.producer.trust.licenceVerified')
          : t('profile.producer.trust.licenceNone'),
    muted: !profile.referenceNumber && !profile.verifiedAt && !profile.verified,
  });

  rows.push({
    key: 'projects',
    label: t('profile.producer.trust.projects'),
    value: String(profile.projectsCount),
  });

  rows.push({
    key: 'paidOnTime',
    label: t('profile.producer.trust.paidOnTime'),
    value:
      profile.paidOnTimePct === null
        ? t('profile.producer.trust.paidOnTimeNone')
        : t('profile.producer.trust.paidOnTimeValue', { pct: profile.paidOnTimePct }),
    muted: profile.paidOnTimePct === null,
  });

  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={3}>
        <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
          {t(
            isOwner
              ? 'profile.producer.trust.label'
              : 'profile.producer.trust.labelViewer',
          ).toUpperCase()}
        </Text>
        <Stack gap={3}>
          {rows.map((row) => (
            <View
              key={row.key}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: space[3],
              }}
            >
              <Text variant="label" tone="secondary" style={{ flexShrink: 1 }}>
                {row.label}
              </Text>
              <Text
                variant="label"
                tone={row.muted ? 'tertiary' : 'primary'}
                weight={row.muted ? '400' : '600'}
                // No textAlign: RN's 'right' is absolute and would pin the
                // value to the wrong edge in Arabic. The row's
                // space-between already puts it at the end, and flexDirection
                // 'row' flips with the layout direction.
                style={{ flexShrink: 1 }}
              >
                {row.value}
              </Text>
            </View>
          ))}
        </Stack>
        <Text variant="caption" tone="tertiary" style={{ color: theme.text.tertiary }}>
          {t(
            isOwner
              ? 'profile.producer.trust.selfReportedNote'
              : 'profile.producer.trust.selfReportedNoteViewer',
          )}
        </Text>
      </Stack>
    </Surface>
  );
}
