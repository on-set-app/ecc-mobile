import { ActivityIndicator, Pressable, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useTranslation } from 'react-i18next';

import { mirrorForDirection } from '../../i18n/direction';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { SHEET_PILL_HEIGHT, sendButtonLook, sheetFillColor, sheetInkColor } from '../sheet-action';
import { useTheme } from '../theme';
import { MIN_TOUCH_TARGET, size } from '../tokens';

// =============================================================================
// SendButton — the composer's send disc (chat; round 4, E4 — decision 10).
// -----------------------------------------------------------------------------
// The same filled primary as a sheet's verb (src/design/sheet-action.ts):
// accent with an ink paper-plane when there is something to send, a muted
// chip disc with a tertiary glyph when there is not — never hidden, never an
// opacity fade. While sending it keeps the fill and shows a spinner, so the
// disc does not change size. The 48 pt target is the Pressable; the 44 pt
// disc sits inside it.
// =============================================================================

interface Props {
  onPress: () => void;
  /** There is text to send and the thread is open. */
  canSend: boolean;
  sending: boolean;
  /** VoiceOver label. Defaults to the chat's "Send". */
  label?: string;
}

const PLANE_STROKE = 1.8;

export function SendButton({ onPress, canSend, sending, label }: Props) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const { t } = useTranslation();
  // Mirror the paper-plane in RTL so it points in the sending direction —
  // same scaleX-flip pattern as DrillInIcon, keyed off the layout direction.
  const mirror = mirrorForDirection(useLayoutDirection());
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
            alignItems: 'center',
            justifyContent: 'center',
            transform: [{ scale: pressed && !reduceMotion ? look.pressedScale : 1 }],
          }}
        >
          {look.spinner ? (
            <ActivityIndicator color={ink} size="small" />
          ) : (
            <Svg width={size.icon} height={size.icon} viewBox="0 0 24 24" fill="none" style={mirror}>
              <Path
                d="M3 11.5 L21 3 L14 21 L11 13 L3 11.5 Z"
                stroke={ink}
                strokeWidth={PLANE_STROKE}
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
