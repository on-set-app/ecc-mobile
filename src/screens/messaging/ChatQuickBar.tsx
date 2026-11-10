import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';

import { Button, Chip } from '@/src/design/components';
import { space } from '@/src/design/tokens';
import {
  quickActionKeys,
  quickReplyKeys,
  type QuickActionContext,
  type QuickActionKey,
  type QuickReplyContext,
  type QuickReplyKey,
} from '@/src/lib/chat-quick-actions';

// =============================================================================
// ChatQuickBar — the strip above the composer.
// -----------------------------------------------------------------------------
// A quick reply FILLS the composer; it never sends. The sender reads their
// own words before they go out, because a tap that silently posts a message
// in someone's name is not a shortcut — it is a mistake they will be blamed
// for.
//
// Producer quick actions do open their existing sheets directly, because
// those sheets are themselves the confirmation step. They are actions, not
// choices, so they render as tinted buttons ahead of the reply chips; a
// "selected" chip would claim a state that does not exist (selection is ink).
//
// Renders nothing when there is nothing to offer, rather than an empty bar.
// =============================================================================

export interface ChatQuickBarProps {
  replyContext: QuickReplyContext;
  actionContext: QuickActionContext;
  /** Fills the composer. Never sends. */
  onPickReply: (text: string) => void;
  onPickAction: (key: QuickActionKey) => void;
}

export function ChatQuickBar({
  replyContext,
  actionContext,
  onPickReply,
  onPickAction,
}: ChatQuickBarProps) {
  const { t } = useTranslation();

  const replies: readonly QuickReplyKey[] = quickReplyKeys(replyContext);
  const actions: readonly QuickActionKey[] = quickActionKeys(actionContext);
  if (replies.length === 0 && actions.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{
        paddingHorizontal: space[4],
        paddingBottom: space[2],
        gap: space[2],
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      {actions.map((key) => (
        <Button
          key={`action-${key}`}
          label={t(`messaging.quickAction.${key}`)}
          variant="tinted"
          size="sm"
          onPress={() => onPickAction(key)}
        />
      ))}
      {replies.map((key) => (
        <Chip
          key={`reply-${key}`}
          label={t(`messaging.quickReply.${key}.chip`)}
          size="sm"
          onPress={() => onPickReply(t(`messaging.quickReply.${key}.text`))}
        />
      ))}
    </ScrollView>
  );
}
