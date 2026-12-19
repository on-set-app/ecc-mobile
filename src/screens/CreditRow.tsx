import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ListRow, Tag, VerifiedMark } from '@/src/design/components';
import { isolate } from '@/src/lib/bidi';
import { formatDayYear } from '@/src/lib/date-format';
import type { CreditView } from '@/src/shared/dto/credits';
import { useProjectTypeDisplay } from '@/src/store/project-types';

// =============================================================================
// CreditRow — one ON-SET credit (a COMPLETED booking) as a list row: the
// project, then "Role · Type · Company · May 2026"; a verified company
// carries the green check trailing. Tapping opens the producer. Used by the
// profile's Credits section and the full credits screen (P-09).
// =============================================================================

/** Credits the profile lists before "Show all N". */
export const CREDITS_PREVIEW_LIMIT = 5;

export function CreditRow({
  credit,
  tagged = false,
}: {
  readonly credit: CreditView;
  /**
   * On the profile, beside self-reported work: an "ON-SET" tag after the
   * title says this one was booked and completed on the platform.
   */
  readonly tagged?: boolean;
}) {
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
      titleAccessory={tagged ? <Tag label={t('profile.credits.onSetTag')} tone="success" /> : undefined}
      trailing={
        credit.producerVerified ? (
          <VerifiedMark size={18} label={t('explore.verified')} />
        ) : undefined
      }
      chevron
      accessibilityLabel={[
        t('profile.credits.viewProducer', { company: isolate(credit.producerCompanyName) }),
        tagged ? t('profile.credits.onSetTag') : null,
      ]
        .filter(Boolean)
        .join(', ')}
      onPress={() =>
        router.push({
          pathname: '/profiles/producer/[id]',
          params: { id: credit.producerId },
        } as never)
      }
    />
  );
}
