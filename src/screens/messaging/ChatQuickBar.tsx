import { useTranslation } from 'react-i18next';
import { ScrollView } from 'react-native';
import Animated, { FadeIn, FadeOut, useReducedMotion } from 'react-native-reanimated';

import { Chip, ChipRow } from '@/src/design/components';
import { MIN_TOUCH_TARGET, motion, space } from '@/src/design/tokens';
import {
  quickReplyKeys,
  quickReplyStripState,
  type QuickReplyContext,
  type QuickReplyKey,
} from '@/src/lib/chat-quick-actions';

import { COMPOSER_SIDE_INSET } from './composer-metrics';

// =============================================================================
// ChatQuickBar — one compact row of reply chips above the composer.
// -----------------------------------------------------------------------------
// A quick reply FILLS the composer; it never sends. The sender reads their
// own words before they go out, because a tap that silently posts a message
// in someone's name is not a shortcut — it is a mistake they will be blamed
// for.
//
//   - Replies only. Producer actions (Send an offer) are rows of the
//     Conversation sheet behind the header's "…".
//   - The design shows the chips only above an empty composer: they go as
//     soon as anything is typed or picked, and after the person's first
//     sent message (`quickReplyStripState`). Reduce Motion: no fade.
//   - It holds to its content height (a horizontal ScrollView grows by
//     default) and sits 8 pt above the composer pill.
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
/** Visible space between the pills and the composer. */
const GAP_ABOVE_COMPOSER = space[2];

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
        // The composer row has its own top padding (space[1]); the chips'
        // lower hit area tucks into it so pill-to-composer is the gap.
        marginBottom: GAP_ABOVE_COMPOSER - CHIP_HIT_OVERHANG - space[1],
      }}
    >
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={{
          paddingHorizontal: COMPOSER_SIDE_INSET,
          paddingVertical: CHIP_HIT_OVERHANG,
          gap: space[2],
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <ChipRow wrap={false}>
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
        </ChipRow>
      </ScrollView>
    </Animated.View>
  );
}
