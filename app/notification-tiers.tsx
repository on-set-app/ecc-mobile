import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { ListGroup, ListRow, Stack, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { TipPlacements } from '@/src/lib/notification-tip';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { usePushPermission } from '@/src/lib/use-push-permission';
import { TIP_BUTTON_KEY } from '@/src/screens/notifications/NotificationsOffTip';
import { useNotificationsOffTip } from '@/src/screens/notifications/use-notifications-off-tip';
import { PrivacySwitchRow } from '@/src/screens/privacy/PrivacySwitchRow';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { usePushSwitch } from '@/src/screens/settings/use-push-switch';
import {
  NotificationPriorities,
  type NotificationPriority,
} from '@/src/shared/enums';

// =============================================================================
// Notifications (Settings → Notifications): the account's push switch and
// this device's permission, then the three tiers — informational, read-only.
// -----------------------------------------------------------------------------
// Push switch (contract B8; read on focus, src/lib/push-switch.ts): the
// account's own switch, with a line saying everything still shows under the
// bell. It stays out on a server without the switch, or until it is read.
//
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
  const pushSwitch = usePushSwitch();

  const deviceRow = pushTip.decision.show ? (
    <ListRow
      icon="iphone"
      title={t('notifTip.settingsRow')}
      value={t('settings.off')}
      accessibilityHint={t(TIP_BUTTON_KEY[pushTip.decision.button])}
      disabled={pushTip.busy}
      onPress={pushTip.onAction}
    />
  ) : pushPermission?.status === 'granted' ? (
    <ListRow icon="iphone" title={t('notifTip.settingsRow')} value={t('settings.on')} />
  ) : null;

  return (
    <SettingsPage title={t('notifTiers.title')} onBack={() => safeBack(router, '/settings')}>
      <Stack gap={6}>
        {pushSwitch.state.kind === 'ready' || deviceRow ? (
          <ListGroup>
            {pushSwitch.state.kind === 'ready' ? (
              <PrivacySwitchRow
                icon="bell"
                title={t('settings.notifications')}
                hint={t('settings.pushHint')}
                value={pushSwitch.state.pushEnabled}
                disabled={pushSwitch.state.saving}
                onValueChange={pushSwitch.change}
              />
            ) : null}
            {deviceRow}
          </ListGroup>
        ) : null}
        <Text variant="callout" tone="secondary" style={{ paddingHorizontal: space[4] }}>
          {t('notifTiers.intro')}
        </Text>
      </Stack>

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
