import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow } from '@/src/design/components';
import { freshnessState, oldestTypedSlotAgeMonths } from '@/src/lib/freshness';
import { VERIFY_IDENTITY_ROUTE } from '@/src/lib/verification-routes';
import { TRUST_LADDER_MAX } from '@/src/shared/constants/trust';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// ProfileProgressRow — the owner's ONE progress row (HIG audit #15).
// -----------------------------------------------------------------------------
// The profile used to carry three progress messages at once ("3 of 4 checks
// done", "missing your appearance details / 96% complete", "photos up to
// date"), and the percentage read as done while the sentence said it wasn't.
// Now one row says the single next thing to do, as a verb ("Add your
// appearance details"); the checks count stays under the name, where it
// opens the Trust checks sheet (P-12). Priority:
//   1. a missing comp-card item (server missingItems, highest weight first)
//   2. stale photos (freshness state 1–3, client-side from typed slots)
//   3. the ID check, when it isn't done
// Nothing left to do → no row.
// =============================================================================

export type ProgressNext =
  | { kind: 'missing'; key: string | undefined }
  | { kind: 'stale'; months: number; state: 1 | 2 | 3 }
  | { kind: 'verify' }
  | null;

/** What the owner should do next, or null when the comp card is done. */
export function nextProfileStep(profile: TalentPublicView): ProgressNext {
  if (profile.completeness < 100) return { kind: 'missing', key: profile.missingItems[0] };
  const months = oldestTypedSlotAgeMonths(profile.media);
  if (months !== null) {
    const state = freshnessState(months);
    if (state !== 0) return { kind: 'stale', months, state };
  }
  if (!profile.idVerifiedAt && profile.verifiedCount < TRUST_LADDER_MAX) return { kind: 'verify' };
  return null;
}

export function ProfileProgressRow({
  profile,
  onCompleteProfile,
}: {
  readonly profile: TalentPublicView;
  readonly onCompleteProfile: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const next = nextProfileStep(profile);
  if (next === null) return null;

  const title =
    next.kind === 'missing'
      ? next.key !== undefined
        ? t([`profile.next.${next.key}`, 'profile.next.generic'])
        : t('profile.next.generic')
      : next.kind === 'stale'
        ? t(`profile.fresh.s${next.state}`, { count: next.months })
        : t('profile.next.verify');
  const onPress =
    next.kind === 'missing'
      ? onCompleteProfile
      : next.kind === 'stale'
        ? () => router.push('/reminders' as never)
        : () => router.push(VERIFY_IDENTITY_ROUTE as never);

  return (
    <ListGroup>
      <ListRow title={title} onPress={onPress} />
    </ListGroup>
  );
}
