import { useTranslation } from 'react-i18next';
import { type StyleProp, type ViewStyle } from 'react-native';

import { Notice } from '@/src/design/components';
import {
  TipButtons,
  TipPlacements,
  type TipButton,
  type TipPlacement,
} from '@/src/lib/notification-tip';

import { useNotificationsOffTip } from './use-notifications-off-tip';

// =============================================================================
// NotificationsOffTip (round 4, C2) — the one shared "notifications are off"
// note, drawn as the design's Notice: one sentence and a "Turn on" text
// action. Renders nothing unless `decideNotificationTip` says to show (or,
// with `fallback`, that screen's own Notice in its place, so a screen never
// shows two).
// -----------------------------------------------------------------------------
// The action asks for permission, opens our explainer, or (when the system
// has said no) opens Settings, where the person turns them on; the hint says
// which. A Notice carries at most one action, so the moment tips no longer
// offer "Not now": they still show at most once a session.
//
// The Settings placement is a list row, not this note: see
// app/notification-tiers.tsx.
// =============================================================================

type NoticePlacement = Exclude<TipPlacement, typeof TipPlacements.Settings>;

const MESSAGE_KEY: Record<NoticePlacement, string> = {
  [TipPlacements.Inbox]: 'notifTip.notice.inbox',
  [TipPlacements.ApplicationSent]: 'notifTip.notice.applicationSent',
  [TipPlacements.ProjectSubmitted]: 'notifTip.notice.projectSubmitted',
  [TipPlacements.Messages]: 'notifTip.notice.messages',
};

export const TIP_BUTTON_KEY: Record<TipButton, string> = {
  [TipButtons.TurnOn]: 'notifTip.turnOn',
  [TipButtons.OpenSettings]: 'notifTip.openSettings',
};

interface Props {
  placement: NoticePlacement;
  /** The screen's own Notice, shown while this note is not (one per screen). */
  fallback?: string;
  /** Spacing around the note where the host layout has no gap of its own. */
  style?: StyleProp<ViewStyle>;
}

export function NotificationsOffTip({ placement, fallback, style }: Props) {
  const { t } = useTranslation();
  const { decision, busy, onAction } = useNotificationsOffTip(placement);
  if (!decision.show) return fallback ? <Notice message={fallback} style={style} /> : null;

  return (
    <Notice
      style={style}
      message={t(MESSAGE_KEY[placement])}
      action={{
        label: t('notifTip.turnOnShort'),
        accessibilityLabel: t(TIP_BUTTON_KEY[decision.button]),
        onPress: () => {
          if (!busy) onAction();
        },
      }}
    />
  );
}
