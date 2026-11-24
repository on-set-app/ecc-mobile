import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import { ListGroup, ListRow, NativeHeader, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { withAuthRoute } from '@/src/lib/route-guard';
import {
  NotificationPriorities,
  type NotificationPriority,
} from '@/src/shared/enums';

// =============================================================================
// Notification tiers (ON-SET Phase 8, E4) — informational, read-only.
// -----------------------------------------------------------------------------
// Three rows, no toggles, on purpose.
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
//
// ON-SET 2: native header; the tiers are an inset grouped list (name as the
// row title, what + how as its second line). Tier names are not statuses,
// so they carry no tag.
// =============================================================================

const TIERS: NotificationPriority[] = [
  NotificationPriorities.Instant,
  NotificationPriorities.Standard,
  NotificationPriorities.Silent,
];

function NotificationTiersScreen() {
  const { t } = useTranslation();
  const theme = useTheme();

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('notifTiers.title')} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[4],
          paddingBottom: space[16],
          gap: space[6],
        }}
      >
        <WithPageIllustration kind="walkie">
          <Text variant="callout" tone="secondary" style={{ paddingHorizontal: space[4] }}>
            {t('notifTiers.intro')}
          </Text>
        </WithPageIllustration>

        <ListGroup footer={t('notifTiers.footer')}>
          {TIERS.map((tier) => (
            <ListRow
              key={tier}
              title={t(`notifTiers.${tier}.name`)}
              subtitle={`${t(`notifTiers.${tier}.what`)} ${t(`notifTiers.${tier}.how`)}`}
            />
          ))}
        </ListGroup>
      </ScrollView>
    </View>
  );
}

export default withAuthRoute(NotificationTiersScreen);
