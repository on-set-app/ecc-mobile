import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { ListGroup, ListRow, Text, VerifiedMark } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { isolate } from '@/src/lib/bidi';
import { formatDayYear } from '@/src/lib/date-format';
import { Section } from '@/src/screens/talent-profile/ProfileSections';
import type { CreditView } from '@/src/shared/dto/credits';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// CreditsPanel — talent's ON-SET work history (one row per COMPLETED
// booking), embedded in the profile.
// -----------------------------------------------------------------------------
// ON-SET 2: an inset list under the ListGroup header "Credits", with
// "Show all N" as its last row. Row title = project (sentence case, never uppercased),
// subtitle = "Role · Type · Company · May 2026"; a verified company carries
// the green check trailing. Tapping a row opens the producer.
// =============================================================================

const PANEL_LIMIT = 5;

export interface CreditsPanelProps {
  talentId: string;
  credits: CreditView[];
  total: number;
}

export function CreditsPanel({ talentId, credits, total }: CreditsPanelProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const showAll = total > PANEL_LIMIT;

  if (credits.length === 0) {
    return (
      <Section title={t('profile.credits.title')}>
        <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
          {t('profile.credits.empty')}
        </Text>
      </Section>
    );
  }

  return (
    <ListGroup header={t('profile.credits.title')}>
      {credits.map((credit) => (
        <CreditRow key={credit.bookingId} credit={credit} />
      ))}
      {showAll ? (
        <ListRow
          key="all"
          title={t('profile.credits.showAll', { count: total })}
          tone="accent"
          accessibilityLabel={t('profile.credits.showAllA11y', { count: total })}
          onPress={() =>
            router.push({
              pathname: '/profiles/talent/[id]/credits',
              params: { id: talentId },
            } as never)
          }
        />
      ) : null}
    </ListGroup>
  );
}

// -----------------------------------------------------------------------------

/** One credit as a list row. Shared with the full credits screen (P-09). */
export function CreditRow({ credit }: { credit: CreditView }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const describeType = useProjectTypeDisplay();
  const subtitle = [
    credit.roleTitle,
    describeType({ typeKey: credit.projectTypeKey, type: credit.projectType }).label,
    credit.producerCompanyName,
    formatDayYear(credit.completedAt, lang),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <ListRow
      title={credit.projectTitle}
      subtitle={subtitle}
      trailing={
        credit.producerVerified ? (
          <VerifiedMark size={18} label={t('explore.verified')} />
        ) : undefined
      }
      chevron
      accessibilityLabel={t('profile.credits.viewProducer', {
        company: isolate(credit.producerCompanyName),
      })}
      onPress={() =>
        router.push({
          pathname: '/profiles/producer/[id]',
          params: { id: credit.producerId },
        } as never)
      }
    />
  );
}
