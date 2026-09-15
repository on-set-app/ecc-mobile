import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { DrillInIcon, Stack, Surface, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import {
  NotificationPriorities,
  type NotificationPriority,
} from '@/src/shared/enums';

// =============================================================================
// Notification tiers (ON-SET Phase 8, E4) — informational, read-only.
// -----------------------------------------------------------------------------
// Three cards, no toggles, on purpose.
//
// A per-tier switch would be a promise the platform cannot keep: the tier is
// decided server-side at write time from the notification's type, and the
// SILENT tier already suppresses push entirely. Shipping toggles would mean
// storing preferences, honouring them in the send path, and explaining what
// happens to a booking result when a talent has muted the tier that carries
// it — a deliverability decision with real consequences, and not one to make
// with a switch nobody read the label of.
//
// What this screen does instead is explain what already happens, and point
// at the two controls that genuinely exist: the OS notification settings,
// and the in-app bell, which shows everything regardless of tier.
// =============================================================================

const TIERS: NotificationPriority[] = [
  NotificationPriorities.Instant,
  NotificationPriorities.Standard,
  NotificationPriorities.Silent,
];

const TONE_BY_TIER = {
  INSTANT: 'accent',
  STANDARD: 'neutral',
  SILENT: 'neutral',
} as const satisfies Record<NotificationPriority, 'accent' | 'neutral'>;

function NotificationTiersScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }} edges={['top']}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[2],
            paddingHorizontal: space[5],
            paddingTop: space[2],
            paddingBottom: space[3],
          }}
        >
          <Pressable
            onPress={() => safeBack(router, '/settings')}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('common.back')}
          >
            <DrillInIcon direction="back" size={20} tone="secondary" />
          </Pressable>
          <Text variant="label" tone="secondary">
            {t('common.back')}
          </Text>
        </View>

        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingBottom: space[16],
          }}
        >
          <Stack gap={5}>
            <Stack gap={2}>
              <Text variant="display">{t('notifTiers.title')}</Text>
              <Text variant="body" tone="secondary">
                {t('notifTiers.intro')}
              </Text>
            </Stack>

            {TIERS.map((tier) => (
              <Surface key={tier} padding={4} radiusKey="lg" variant="outlined">
                <Stack gap={2}>
                  <View style={{ flexDirection: 'row' }}>
                    <Tag
                      label={t(`notifTiers.${tier}.name`)}
                      tone={TONE_BY_TIER[tier]}
                      size="md"
                    />
                  </View>
                  <Text variant="bodySm" tone="secondary">
                    {t(`notifTiers.${tier}.what`)}
                  </Text>
                  <Text variant="bodySm" tone="tertiary">
                    {t(`notifTiers.${tier}.how`)}
                  </Text>
                </Stack>
              </Surface>
            ))}

            <Text variant="bodySm" tone="tertiary">
              {t('notifTiers.footer')}
            </Text>
          </Stack>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

export default withAuthRoute(NotificationTiersScreen);
