import { ActivityIndicator, Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { SEND_DIMMED_OPACITY, SHEET_PILL_HEIGHT, sendButtonLook, sheetFillColor, sheetInkColor } from '../sheet-action';
import { useTheme } from '../theme';
import { MIN_TOUCH_TARGET, size } from '../tokens';

// =============================================================================
// SendButton — the composer's send disc (chat).
// -----------------------------------------------------------------------------
// The design's gold disc with an up arrow, inside the composer pill: the
// accent fill with an ink arrow when there is something to send, the same
// disc dimmed when there is not (never hidden), and a spinner in the arrow's
// place while sending, so the disc does not change size. The look is
// src/design/sheet-action.ts (sendButtonLook). The arrow points up in both
// directions, so it is never mirrored. The 48 pt target is the Pressable;
// the 44 pt disc sits inside it.
// =============================================================================

interface Props {
  onPress: () => void;
  /** There is text to send and the thread is open. */
  canSend: boolean;
  sending: boolean;
  /** VoiceOver label. Defaults to the chat's "Send". */
  label?: string;
}

const ARROW_STROKE = 2;

export function SendButton({ onPress, canSend, sending, label }: Props) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const { t } = useTranslation();
  const look = sendButtonLook({ canSend, sending });
  const ink = sheetInkColor(look.ink, theme.scheme);
  return (
    <Pressable
      onPress={onPress}
      disabled={!look.pressable}
      accessibilityRole="button"
      accessibilityLabel={label ?? t('messaging.sendCta', { defaultValue: 'Send' })}
      accessibilityState={{ disabled: !look.pressable, busy: sending }}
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
            width: SHEET_PILL_HEIGHT,
            height: SHEET_PILL_HEIGHT,
            borderRadius: SHEET_PILL_HEIGHT / 2,
            backgroundColor:
              look.fill && look.pressedFill
                ? sheetFillColor(pressed ? look.pressedFill : look.fill, theme.scheme)
                : undefined,
            opacity: look.dimmed ? SEND_DIMMED_OPACITY : 1,
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale: pressed && !reduceMotion ? look.pressedScale : 1 }],
          }}
        >
          {look.spinner ? (
            <ActivityIndicator color={ink} size="small" />
          ) : (
            <Svg width={size.icon} height={size.icon} viewBox="0 0 24 24" fill="none">
              <Path
                d="M12 19.5V4.5M5.5 11 12 4.5l6.5 6.5"
                stroke={ink}
                strokeWidth={ARROW_STROKE}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
          )}
        </View>
      )}
    </Pressable>
  );
}
