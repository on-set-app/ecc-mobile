import { useTranslation } from 'react-i18next';

import { Avatar, ListGroup, ListRow, VerifiedMark } from '@/src/design/components';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';

// =============================================================================
// ProducerTrustRow — "Project owner" on the role and project pages, as the
// design draws it: one card holding one icon row. The producer's logo (or
// the person icon box), the name with its check when verified, and one line:
// "Verified producer · Contact after application", with the producer's
// rating and paid-on-time share in place of the second half once their
// public profile has them. The row opens the producer's profile.
// =============================================================================

const LOGO_SIZE = 41;
const VERIFIED_SIZE = 16;

export interface ProducerTrustRowProps {
  readonly name: string;
  readonly verified: boolean;
  /** The public profile; null while loading or when it failed (trust line falls back). */
  readonly profile: ProducerPublicProfile | null;
  readonly onPress: () => void;
}

/** "Rated 4.8 by 12 · 96% paid on time", or '' when the profile has neither. */
function useProducerTrustLine(profile: ProducerPublicProfile | null): string {
  const { t } = useTranslation();
  if (!profile) return '';
  return [
    profile.ratingAvg !== null && profile.ratingCount > 0
      ? t('roles.detail.rating', { rating: profile.ratingAvg.toFixed(1), count: profile.ratingCount })
      : null,
    profile.paidOnTimePct !== null ? t('roles.detail.paidOnTime', { pct: profile.paidOnTimePct }) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function ProducerTrustRow({ name, verified, profile, onPress }: ProducerTrustRowProps) {
  const { t } = useTranslation();
  const trust = useProducerTrustLine(profile);
  const line = [
    verified ? t('roles.detail.verifiedProducer') : t('roles.detail.notVerified'),
    trust || t('roles.detail.contactAfter'),
  ].join(' · ');
  const logo = profile?.logoUrl;
  return (
    <ListGroup>
      <ListRow
        title={name}
        subtitle={line}
        {...(logo
          ? { leading: <Avatar name={name} photoUrl={logo} size={LOGO_SIZE} /> }
          : { icon: 'person.crop.circle' as const })}
        titleAccessory={verified ? <VerifiedMark size={VERIFIED_SIZE} label={t('explore.verified')} /> : undefined}
        accessibilityLabel={[name, verified ? t('explore.verified') : null, line].filter(Boolean).join(', ')}
        onPress={onPress}
      />
    </ListGroup>
  );
}
