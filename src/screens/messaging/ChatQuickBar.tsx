import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { Chip } from '@/src/design/components';
import { MIN_TOUCH_TARGET, motion, space } from '@/src/design/tokens';
import {
  quickReplyKeys,
  quickReplyStripState,
  type QuickReplyContext,
  type QuickReplyKey,
} from '@/src/lib/chat-quick-actions';

import { COMPOSER_FIELD_LIFT } from './composer-metrics';

// =============================================================================
// ChatQuickBar — one compact row of reply chips, attached to the input bar.
// -----------------------------------------------------------------------------
// A quick reply FILLS the composer; it never sends. The sender reads their
// own words before they go out, because a tap that silently posts a message
// in someone's name is not a shortcut — it is a mistake they will be blamed
// for.
//
// Round 4 (E5):
//   - Replies only. Producer actions live behind the + in the input bar
//     (ChatActionsButton), so this stays one clean row.
//   - It stays up while the keyboard is open and fades once the person
//     starts writing their own words or has sent their first message
//     (`quickReplyStripState`). Reduce Motion: no fade, it just goes.
//   - It holds to its content height (a horizontal ScrollView grows by
//     default, which opened a gap above the composer) and sits 8 pt above
//     the input field.
//   - Order is logical (most likely opener first); the row lays out from
//     the reading start, so it mirrors in Arabic by itself.
// =============================================================================

/** Sm chip pill height (Chip draws 32 for `size="sm"`). */
const CHIP_SM_HEIGHT = 32;
/**
 * Chip hangs its 48 pt hit area 8 pt above and below the pill. The row pads
 * by that much so the ScrollView, which clips, never trims the target.
 */
const CHIP_HIT_OVERHANG = (MIN_TOUCH_TARGET - CHIP_SM_HEIGHT) / 2;
/** Visible space between the pills and the input field. */
const GAP_ABOVE_FIELD = space[2];
/**
 * The composer row has `space[2]` of top padding, and its field sits a
 * further COMPOSER_FIELD_LIFT below that (bottom-aligned against the 48 pt
 * buttons). The strip tucks into that space so pill-to-field is exactly
 * GAP_ABOVE_FIELD; the composer row is `box-none`, so the chips' lower hit
 * area still takes taps where the two overlap.
 */
const COMPOSER_TOP_PADDING = space[2];

export interface ChatQuickBarProps {
  replyContext: QuickReplyContext;
  /** The composer's current text — the strip folds once it is the person's own. */
  draft: string;
  /** Fills the composer. Never sends. */
  onPickReply: (text: string) => void;
}

export function ChatQuickBar({ replyContext, draft, onPickReply }: ChatQuickBarProps) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();

  const keys: readonly QuickReplyKey[] = quickReplyKeys(replyContext);
  const textFor = (key: QuickReplyKey) => t(`messaging.quickReply.${key}.text`);
  const { visible, selectedKey } = quickReplyStripState({ keys, draft, textFor });
  if (!visible) return null;

  return (
    <Animated.View
      entering={reduceMotion ? undefined : FadeIn.duration(motion.duration.fast)}
      exiting={reduceMotion ? undefined : FadeOut.duration(motion.duration.fast)}
      style={{
        marginBottom:
          GAP_ABOVE_FIELD - CHIP_HIT_OVERHANG - COMPOSER_TOP_PADDING - COMPOSER_FIELD_LIFT,
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingVertical: CHIP_HIT_OVERHANG,
          gap: space[2],
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        {keys.map((key) => (
          <Chip
            key={key}
            label={t(`messaging.quickReply.${key}.chip`)}
            accessibilityHint={t('messaging.quickReplyHint')}
            selected={key === selectedKey}
            size="sm"
            onPress={() => onPickReply(textFor(key))}
          />
        ))}
      </ScrollView>
    </Animated.View>
  );
}
