import { useTranslation } from 'react-i18next';

import { Stack, Surface, Text } from '@/src/design/components';
import type { ProducerPublicView } from '@/src/shared/dto/producer';

/**
 * "12 Jun 2026" — with the year, unlike formatTapeDate. A verification check
 * from four years ago and one from last month say very different things about
 * a producer, and dropping the year hides the difference.
 */
function formatCheckedDate(iso: string, lang: 'en' | 'ar'): string {
  return new Date(iso).toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

// =============================================================================
// ProducerTrustCard (ON-SET Phase 6) — what the platform actually checked.
// -----------------------------------------------------------------------------
// Every line here is either a fact the platform verified itself (licence
// number, check date, published project count) or is explicitly labelled as
// talent-reported (paid-on-time). Mixing the two without saying which is
// which would let a self-reported number borrow the platform's credibility.
//
// Renders nothing when there is nothing verified to show. An empty trust
// card that says "no information" is worse than no card: it reads as a
// finding rather than an absence.
// =============================================================================

export interface ProducerTrustCardProps {
  readonly profile: ProducerPublicView;
  readonly lang: 'en' | 'ar';
}

export function ProducerTrustCard({ profile, lang }: ProducerTrustCardProps) {
  const { t } = useTranslation();

  const hasLicence = Boolean(profile.referenceNumber && profile.verifiedAt);
  const hasProjects = profile.projectsCount > 0;
  const hasPaidSignal = profile.paidOnTimePct !== null;

  if (!hasLicence && !hasProjects && !hasPaidSignal) return null;

  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Stack gap={3}>
        <Text variant="caption" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
          {t('trust.cardTitle').toUpperCase()}
        </Text>

        {hasLicence && profile.verifiedAt ? (
          <Stack gap={1}>
            <Text variant="body" tone="primary">
              {t('trust.licence', { number: profile.referenceNumber })}
            </Text>
            <Text variant="caption" tone="tertiary">
              {t('trust.checkedOn', {
                date: formatCheckedDate(profile.verifiedAt, lang),
              })}
            </Text>
          </Stack>
        ) : null}

        {hasProjects ? (
          <Text variant="body" tone="primary">
            {t('trust.projects', { count: profile.projectsCount })}
          </Text>
        ) : null}

        {hasPaidSignal ? (
          <Stack gap={1}>
            <Text variant="body" tone="primary">
              {t('trust.paidOnTime', { pct: profile.paidOnTimePct })}
            </Text>
            {/* Not optional fine print. The platform cannot see a bank
                transfer, so this number is only as good as what talent
                reported — and saying so is the difference between a signal
                and a claim. */}
            <Text variant="caption" tone="tertiary">
              {t('trust.paidOnTimeDisclaimer')}
            </Text>
          </Stack>
        ) : null}
      </Stack>
    </Surface>
  );
}
