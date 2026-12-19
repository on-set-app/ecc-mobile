import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Avatar, DisclosureChevron, Text, VerifiedMark } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import type { ProducerPublicProfile } from '@/src/shared/dto/credits';

// =============================================================================
// ProducerTrustRow — who is casting, inside the lead card of the role and
// project pages: logo (or initials), the name with its green check when
// verified, and one line of trust from the producer's public profile
// (rating, "96% paid on time") or, without one, whether ON-SET verified
// them. The whole row opens the producer's profile.
// =============================================================================

const LOGO_SIZE = 40;
const VERIFIED_SIZE = 16;
/** Pressed state on a row inside a card: the fill, not an opacity fade. */
const PRESSED_INSET = space[2];

export interface ProducerTrustRowProps {
  readonly name: string;
  readonly verified: boolean;
  /** The public profile; null while loading or when it failed (trust line falls back). */
  readonly profile: ProducerPublicProfile | null;
  readonly onPress: () => void;
}

/** "Rated 4.8 by 12 · 96% paid on time", or '' when the profile has neither. */
export function useProducerTrustLine(profile: ProducerPublicProfile | null): string {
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
  const theme = useTheme();
  const trust = useProducerTrustLine(profile);
  const line = trust || (verified ? t('roles.detail.verifiedProducer') : t('roles.detail.notVerified'));
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[name, verified ? t('explore.verified') : null, line].filter(Boolean).join(', ')}
      style={({ pressed }) => ({
        minHeight: MIN_TOUCH_TARGET,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        marginHorizontal: -PRESSED_INSET,
        paddingHorizontal: PRESSED_INSET,
        paddingVertical: space[1],
        borderRadius: radius.md,
        backgroundColor: pressed ? theme.pressedFill : 'transparent',
      })}
    >
      <Avatar name={name} photoUrl={profile?.logoUrl ?? undefined} size={LOGO_SIZE} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <Text variant="rowTitle" numberOfLines={2} style={{ flexShrink: 1 }} uiDirection>
            {name}
          </Text>
          {verified ? <VerifiedMark size={VERIFIED_SIZE} label={t('explore.verified')} /> : null}
        </View>
        <Text variant="subhead" tone="secondary" tabular>
          {line}
        </Text>
      </View>
      <DisclosureChevron />
    </Pressable>
  );
}
