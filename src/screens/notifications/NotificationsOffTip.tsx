import { useTranslation } from 'react-i18next';
import { View, type StyleProp, type ViewStyle } from 'react-native';

import { Button, Stack, Surface, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import {
  TipButtons,
  TipPlacements,
  isMomentTipPlacement,
  type TipButton,
  type TipPlacement,
} from '@/src/lib/notification-tip';

import { useNotificationsOffTip } from './use-notifications-off-tip';

// =============================================================================
// NotificationsOffTip (round 4, C2) — the one shared "notifications are off"
// tip. Renders nothing unless `decideNotificationTip` says to show.
// -----------------------------------------------------------------------------
// The same flat card + small tinted button as the saved-search push notice: a
// box because the user can act on it (DESIGN.md). The headline says what the
// user gains; the button names what it does ("Turn on notifications" / "Open
// Settings"), never "Allow". Moment tips add "Not now", which hides that
// placement for 30 days; the inbox tip has no dismiss and stays while
// notifications are off. Both controls are design-system Buttons, so their
// hit areas already reach the minimum touch target.
//
// The Settings placement is a list row, not this card: see app/settings.tsx.
// =============================================================================

type CardPlacement = Exclude<TipPlacement, typeof TipPlacements.Settings>;

const TITLE_KEY: Record<CardPlacement, string> = {
  [TipPlacements.Inbox]: 'notifTip.inbox.title',
  [TipPlacements.ApplicationSent]: 'notifTip.applicationSent.title',
  [TipPlacements.ProjectSubmitted]: 'notifTip.projectSubmitted.title',
  [TipPlacements.Messages]: 'notifTip.messages.title',
};

const BODY_KEY: Record<CardPlacement, string> = {
  [TipPlacements.Inbox]: 'notifTip.inbox.body',
  [TipPlacements.ApplicationSent]: 'notifTip.offBody',
  [TipPlacements.ProjectSubmitted]: 'notifTip.offBody',
  [TipPlacements.Messages]: 'notifTip.offBody',
};

export const TIP_BUTTON_KEY: Record<TipButton, string> = {
  [TipButtons.TurnOn]: 'notifTip.turnOn',
  [TipButtons.OpenSettings]: 'notifTip.openSettings',
};

interface Props {
  placement: CardPlacement;
  /** Spacing around the card where the host layout has no gap of its own. */
  style?: StyleProp<ViewStyle>;
}

export function NotificationsOffTip({ placement, style }: Props) {
  const { t } = useTranslation();
  const { decision, busy, onAction, onDismiss } = useNotificationsOffTip(placement);
  if (!decision.show) return null;

  return (
    <Surface padding={4} style={style}>
      <Stack gap={3}>
        <View style={{ gap: space[1] }}>
          <Text variant="headline" accessibilityRole="header">
            {t(TITLE_KEY[placement])}
          </Text>
          <Text variant="subhead" tone="secondary">
            {t(BODY_KEY[placement])}
          </Text>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] }}>
          <Button
            label={t(TIP_BUTTON_KEY[decision.button])}
            variant="tinted"
            size="sm"
            loading={busy}
            onPress={onAction}
          />
          {isMomentTipPlacement(placement) ? (
            <Button
              label={t('notifTip.notNow')}
              accessibilityHint={t('notifTip.notNowHint')}
              variant="ghost"
              size="sm"
              disabled={busy}
              onPress={onDismiss}
            />
          ) : null}
        </View>
      </Stack>
    </Surface>
  );
}
