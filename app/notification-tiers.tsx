import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow, Stack, Text } from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { space } from '@/src/design/tokens';
import { TipPlacements } from '@/src/lib/notification-tip';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { usePushPermission } from '@/src/lib/use-push-permission';
import { TIP_BUTTON_KEY } from '@/src/screens/notifications/NotificationsOffTip';
import { useNotificationsOffTip } from '@/src/screens/notifications/use-notifications-off-tip';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import {
  NotificationPriorities,
  type NotificationPriority,
} from '@/src/shared/enums';

// =============================================================================
// Notifications (Settings → Notifications): this device's permission, then
// the three tiers — informational, read-only.
// -----------------------------------------------------------------------------
// Device (C2): the OS permission as a status row. Off is tappable and does
// the most direct thing the OS still allows (src/lib/notification-tip.ts):
// our primer, the OS prompt, or the system Settings page.
//
// Tiers: three rows, no toggles, on purpose. A per-tier switch would be a
// promise the platform cannot keep: the tier is decided server-side at write
// time from the notification's type, and the SILENT tier already suppresses
// push entirely. Shipping toggles would mean storing preferences, honouring
// them in the send path, and explaining what happens to a booking result
// when a talent has muted the tier that carries it — a deliverability
// decision with real consequences, and not one to make with a switch nobody
// read the label of. So the page explains what already happens, and points
// at the two controls that genuinely exist: the OS notification settings,
// and the in-app bell, which shows everything regardless of tier. Tier names
// are not statuses, so they carry no tag.
// =============================================================================

const TIERS: NotificationPriority[] = [
  NotificationPriorities.Instant,
  NotificationPriorities.Standard,
  NotificationPriorities.Silent,
];

function NotificationTiersScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const pushPermission = usePushPermission();
  const pushTip = useNotificationsOffTip(TipPlacements.Settings);

  const deviceRow = pushTip.decision.show ? (
    <ListRow
      icon="bell"
      title={t('notifTip.settingsRow')}
      value={t('notifTip.statusOff')}
      accessibilityHint={t(TIP_BUTTON_KEY[pushTip.decision.button])}
      disabled={pushTip.busy}
      onPress={pushTip.onAction}
    />
  ) : pushPermission?.status === 'granted' ? (
    <ListRow icon="bell" title={t('notifTip.settingsRow')} value={t('notifTip.statusOn')} />
  ) : null;

  return (
    <SettingsPage title={t('notifTiers.title')} onBack={() => safeBack(router, '/settings')}>
      <WithPageIllustration kind="walkie">
        <Stack gap={6}>
          {deviceRow ? <ListGroup>{deviceRow}</ListGroup> : null}
          <Text variant="callout" tone="secondary" style={{ paddingHorizontal: space[4] }}>
            {t('notifTiers.intro')}
          </Text>
        </Stack>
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
    </SettingsPage>
  );
}

export default withAuthRoute(NotificationTiersScreen);
