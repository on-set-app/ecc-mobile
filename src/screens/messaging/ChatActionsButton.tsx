import { useTranslation } from 'react-i18next';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';

import { useConfirmSheet } from '@/src/design/components';
import { PlusGlyph } from '@/src/design/icons/glyphs';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, size } from '@/src/design/tokens';
import {
  quickActionKeys,
  type QuickActionContext,
  type QuickActionKey,
} from '@/src/lib/chat-quick-actions';

// =============================================================================
// ChatActionsButton — the + at the start of the input bar (round 4, E5).
// -----------------------------------------------------------------------------
// Producer actions (ask for a self-tape, send an offer) used to ride in the
// suggestion strip and left with it once the producer had written. Behind
// the + they stay reachable for the whole conversation, and the strip stays
// one clean row of replies.
//
// It opens the app's menu sheet (useConfirmSheet, `presentation: 'menu'`);
// the sheet it leads to is itself the confirmation step. The glyph is
// symmetric and the button sits at the row's start, so RTL mirrors it with
// no special case. Renders nothing when there is nothing to offer (talent,
// archived threads, or both actions already outstanding).
// =============================================================================

/** The drawn disc inside the 48 pt target — same size as the send disc. */
const ACTIONS_DISC = 40;

export interface ChatActionsButtonProps {
  actionContext: QuickActionContext;
  onPickAction: (key: QuickActionKey) => void;
}

export function ChatActionsButton({ actionContext, onPickAction }: ChatActionsButtonProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const confirmSheet = useConfirmSheet();

  const actions: readonly QuickActionKey[] = quickActionKeys(actionContext);
  if (actions.length === 0) return null;

  const openMenu = () => {
    // The keyboard would otherwise sit over the menu and the sheet after it.
    Keyboard.dismiss();
    confirmSheet.show({
      presentation: 'menu',
      title: t('messaging.actionsMenu.title'),
      cancelLabel: t('common.cancel'),
      actions: actions.map((key) => ({
        label: t(`messaging.quickAction.${key}`),
        onPress: () => onPickAction(key),
      })),
    });
  };

  return (
    <Pressable
      onPress={openMenu}
      accessibilityRole="button"
      accessibilityLabel={t('messaging.actionsMenu.a11y')}
      style={{
        width: MIN_TOUCH_TARGET,
        height: MIN_TOUCH_TARGET,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {({ pressed }) => (
        <View
          style={{
            width: ACTIONS_DISC,
            height: ACTIONS_DISC,
            borderRadius: ACTIONS_DISC / 2,
            // The field's own look (surface + control outline), so the +
            // reads as part of the input bar, not a second accent.
            backgroundColor: pressed ? theme.pressedFill : theme.surface,
            borderWidth: StyleSheet.hairlineWidth,
            borderColor: theme.borderControl,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <PlusGlyph size={size.icon} color={theme.text.primary} />
        </View>
      )}
    </Pressable>
  );
}
