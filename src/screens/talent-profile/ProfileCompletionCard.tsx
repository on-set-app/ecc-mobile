import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { DisclosureChevron, ProgressBar, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { freshnessState, oldestTypedSlotAgeMonths } from '@/src/lib/freshness';
import { VERIFY_IDENTITY_ROUTE } from '@/src/lib/verification-routes';
import { TRUST_LADDER_MAX } from '@/src/shared/constants/trust';
import type { TalentPublicView } from '@/src/shared/dto/talent';

// =============================================================================
// ProfileCompletionCard — the owner's ONE "Complete your profile" card
// (ProfileOverview board; HIG audit #15: one progress message, not three).
// The completeness percentage with its bar, and the single next thing to do
// as a verb ("Add your appearance details"), which opens where it is done.
// Priority of the next step:
//   1. a missing comp-card item (server missingItems, highest weight first)
//   2. stale photos (freshness state 1–3, client-side from typed slots)
//   3. the ID check, when it isn't done
// Nothing left to do → no card.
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

const BAR_HEIGHT = 6;

export function ProfileCompletionCard({
  profile,
  onCompleteProfile,
}: {
  readonly profile: TalentPublicView;
  readonly onCompleteProfile: () => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const next = nextProfileStep(profile);
  if (next === null) return null;

  const step =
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
  const title = t('profile.completeTitle');
  const percent = `${profile.completeness}%`;

  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: radius.lg,
        paddingHorizontal: space[4],
        paddingTop: space[4],
        paddingBottom: space[1],
        gap: space[2],
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[3] }}>
        <Text variant="headline" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        <Text variant="headline" tone="accent" tabular>
          {percent}
        </Text>
      </View>
      <ProgressBar
        value={profile.completeness}
        max={100}
        height={BAR_HEIGHT}
        accessibilityLabel={title}
      />
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={step}
        style={({ pressed }) => ({
          minHeight: MIN_TOUCH_TARGET,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          opacity: pressed ? 0.6 : 1,
        })}
      >
        <Text variant="subhead" tone="secondary" style={{ flex: 1 }}>
          {step}
        </Text>
        <DisclosureChevron />
      </Pressable>
    </View>
  );
}
