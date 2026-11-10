import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import { formatDayYear } from '@/src/lib/date-format';
import { TRUST_PAID_ATTESTATION_MIN_SAMPLE } from '@/src/shared/constants/trust';
import type { ProducerPublicView } from '@/src/shared/dto/producer';

// =============================================================================
// ProducerTrustCard — what the platform checked about a producer.
// -----------------------------------------------------------------------------
// The same facts in both directions, so a producer can tell how they look
// before deciding whether to fix anything. That symmetry is the point: a
// trust surface a producer cannot inspect is one they cannot correct.
//
// ON-SET 2: an inset list (label leading, value trailing) for what ON-SET
// checked, and "paid on time" as ONE sentence under it, never a hero metric
// (T-09). paidOnTimePct is TALENT-REPORTED, not verified, and null below
// the minimum sample; the sentence says both. Rendering 0% for "nobody has
// answered yet" would be a fabricated accusation.
//
// `audience` picks whose side the copy speaks from: 'owner' is the producer
// looking at their own card, 'viewer' a talent reading a public profile.
// =============================================================================

export type TrustCardAudience = 'owner' | 'viewer';

export interface ProducerTrustCardProps {
  profile: ProducerPublicView;
  lang: 'en' | 'ar';
  audience?: TrustCardAudience;
}

export function ProducerTrustCard({ profile, lang, audience = 'owner' }: ProducerTrustCardProps) {
  const { t } = useTranslation();
  const isOwner = audience === 'owner';

  const licence = profile.referenceNumber
    ? profile.verifiedAt
      ? t('profile.producer.trust.licenceChecked', {
          number: profile.referenceNumber,
          date: formatDayYear(profile.verifiedAt, lang),
        })
      : profile.referenceNumber
    : // Verified with no reference number on file: say it was checked
      // rather than "Not recorded", which contradicts the verified check
      // the same producer carries everywhere else.
      profile.verifiedAt
      ? t('profile.producer.trust.licenceCheckedNoNumber', {
          date: formatDayYear(profile.verifiedAt, lang),
        })
      : // QA 2026-11-02: verified before verifiedAt was recorded.
        profile.verified
        ? t('profile.producer.trust.licenceVerified')
        : t('profile.producer.trust.licenceNone');

  const paidSentence =
    profile.paidOnTimePct === null
      ? t('profile.producer.trust.paidOnTimeFew', { count: TRUST_PAID_ATTESTATION_MIN_SAMPLE })
      : t('profile.producer.trust.paidOnTimeSentence', { pct: profile.paidOnTimePct });

  return (
    <ListGroup
      header={t(isOwner ? 'profile.producer.trust.label' : 'profile.producer.trust.labelViewer')}
      footer={paidSentence}
    >
      <ListRow kind="fact" title={t('profile.producer.trust.licence')} value={licence} />
      <ListRow
        kind="fact"
        title={t('profile.producer.trust.projects')}
        value={String(profile.projectsCount)}
      />
    </ListGroup>
  );
}
