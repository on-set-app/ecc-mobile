import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import {
  freshnessState,
  oldestTypedSlotAgeMonths,
  type FreshnessState,
} from '@/src/lib/freshness';
import type { MediaAssetView } from '@/src/shared/dto/media';

// =============================================================================
// FreshnessBanner — owner-only nudge below the gallery (ON-SET Phase 4
// §1.6). State derives client-side from the OLDEST filled typed-slot
// photo age (freshness.ts):
//   0 <6mo  — quiet green "up to date", not tappable
//   1 6–9mo — gentle nudge, tap → /reminders
//   2 9–12mo — update prompt + "Update now" pill
//   3 ≥12mo — over a year + "Update now" pill
// Hidden entirely when no typed-slot photo exists (the completeness card
// owns the "add photos" story).
// =============================================================================

// `count` (not `n`) so i18next selects the right plural form — state 0
// covers 0–5 months, so "0 months ago" / "1 months ago" were reachable.
const STATE_COPY: Record<FreshnessState, { key: string; defaultValue: string }> = {
  0: {
    key: 'profile.fresh.s0',
    defaultValue: 'Photos up to date — last updated {{count}} months ago',
  },
  1: {
    key: 'profile.fresh.s1',
    defaultValue: 'Your photos are {{count}} months old — want to refresh them?',
  },
  2: {
    key: 'profile.fresh.s2',
    defaultValue: 'Time to update your photos — fresher profiles rank higher',
  },
  3: {
    key: 'profile.fresh.s3',
    defaultValue: 'Photos last updated: over a year ago',
  },
};

export function FreshnessBanner({ media }: { readonly media: MediaAssetView[] }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();

  const months = oldestTypedSlotAgeMonths(media);
  if (months === null) return null;
  const state = freshnessState(months);

  const fresh = state === 0;
  const backgroundColor = fresh ? theme.successSoft : theme.warningSoft;
  const ink = fresh ? theme.successInk : theme.warningInk;
  const copy = STATE_COPY[state];
  const label = t(copy.key, { defaultValue: copy.defaultValue, count: months });
  const tappable = state >= 1;
  const openReminders = () => router.push('/reminders' as never);

  return (
    <Pressable
      onPress={tappable ? openReminders : undefined}
      disabled={!tappable}
      accessibilityRole={tappable ? 'button' : undefined}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        marginHorizontal: space[5],
        borderRadius: radius.md,
        backgroundColor,
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        opacity: pressed && tappable ? 0.85 : 1,
      })}
    >
      <Text variant="bodySm" weight="600" style={{ flex: 1, color: ink }}>
        {label}
      </Text>
      {state >= 2 ? (
        <View
          style={{
            borderRadius: radius.pill,
            backgroundColor: theme.accent,
            paddingHorizontal: space[3],
            paddingVertical: space[1],
          }}
        >
          <Text variant="caption" weight="700" compact style={{ color: theme.accentContrast }}>
            {t('profile.fresh.update', { defaultValue: 'Update now' })}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
