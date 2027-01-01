import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { useReducedMotion } from 'react-native-reanimated';

import { AccentSurface, useCapsuleRadius, useSystemPressResponse } from '@/components/ui/chrome-material';

import { SHEET_PILL_HEIGHT, sheetActionLook, sheetFillColor, sheetInkColor } from '../sheet-action';
import { useTheme } from '../theme';
import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { Text } from './Text';

// A navigation-bar text action (Cancel, Done, Save, Edit). Plain text, never
// underlined: the confirming verb is semibold, Cancel is regular (HIG).
// Tint is ink; a disabled verb is tertiary.
//
// `prominent` (round 4, E4 — decision 10) draws a sheet's confirming verb as
// the shared gold primary: the primary Button's gold glass (AccentSurface, a
// capsule at the sheet pill's 44 pt height) and its dark label, a red pill
// when `tone="danger"`, the muted chip fill when disabled (never hidden), and
// a spinner that keeps the pill's size while `busy`. The look comes from
// src/design/sheet-action.ts. A sheet's Cancel or Back is not text: it is the
// round close or back button at the leading edge (SheetCloseButton).
/** Same floor as Button's label. */
const PILL_MIN_FONT_SCALE = 0.85;

interface Props {
  label: string;
  onPress: () => void;
  /** The confirming verb of a form sheet (Save, Send, Done). */
  emphasized?: boolean;
  /** Draw the verb as the sheet's filled primary pill. */
  prominent?: boolean;
  disabled?: boolean;
  /** Request in flight: a spinner in place of the label, same size. */
  busy?: boolean;
  tone?: 'primary' | 'danger';
  /** What happens, or why it is disabled ("Tick the agreement to continue"). */
  accessibilityHint?: string;
}

export function HeaderTextButton({
  label,
  onPress,
  emphasized = false,
  prominent = false,
  disabled = false,
  busy = false,
  tone = 'primary',
  accessibilityHint,
}: Props) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const look = sheetActionLook({ prominent, tone, disabled, busy });
  const ink = sheetInkColor(look.ink, theme.scheme);
  const weight = prominent || emphasized ? '600' : '400';
  const gold = look.shape === 'pill' && (look.fill === 'accent' || look.fill === 'chip');
  const capsule = useCapsuleRadius(SHEET_PILL_HEIGHT);
  // On its own glass the system answers the touch: no press scale on top.
  const systemPress = useSystemPressResponse(gold && look.fill === 'accent' ? 'goldButton' : undefined);
  const labelView = (
    <>
      {/* The label stays laid out while busy so the pill keeps its width. */}
      <Text
        variant="headline"
        weight={weight}
        compact
        numberOfLines={1}
        // A long translation shrinks a little in a pill instead of clipping.
        adjustsFontSizeToFit={look.shape === 'pill'}
        minimumFontScale={PILL_MIN_FONT_SCALE}
        style={{ color: ink, opacity: look.spinner ? 0 : 1 }}
      >
        {label}
      </Text>
      {look.spinner ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
          <ActivityIndicator size="small" color={ink} />
        </View>
      ) : null}
    </>
  );
  const pillBox = {
    minHeight: SHEET_PILL_HEIGHT,
    minWidth: SHEET_PILL_HEIGHT,
    paddingHorizontal: space[4],
    alignItems: 'center',
    justifyContent: 'center',
  } as const;
  return (
    <Pressable
      onPress={onPress}
      disabled={!look.pressable}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !look.pressable, busy }}
      hitSlop={8}
      style={{
        minHeight: MIN_TOUCH_TARGET,
        minWidth: MIN_TOUCH_TARGET,
        justifyContent: 'center',
        // Text keeps the old start-aligned stretch, so pushed-screen headers
        // and in-content Cancels do not move; only a pill is centred.
        ...(look.shape === 'pill' ? { alignItems: 'center' as const, paddingHorizontal: 0 } : { paddingHorizontal: space[1] }),
        // Native bars inset their items by the layout margin; the web JS
        // header does not, which left text actions 4 pt from the edge.
        marginHorizontal: Platform.OS === 'web' ? space[3] : 0,
      }}
    >
      {({ pressed }) => {
        const scale = pressed && !reduceMotion && !systemPress ? look.pressedScale : 1;
        if (gold) {
          // The shared gold primary (Button `primary`): gold glass on iOS 26+,
          // the gold gradient elsewhere, the chip fill while disabled.
          return (
            <AccentSurface
              cornerRadius={capsule.cornerRadius}
              onLayout={capsule.onLayout}
              pressed={pressed}
              disabled={look.fill === 'chip'}
              interactive={look.pressable}
              style={[pillBox, { transform: [{ scale }] }]}
            >
              {labelView}
            </AccentSurface>
          );
        }
        return (
          <View
            style={
              look.fill && look.pressedFill
                ? [
                    pillBox,
                    {
                      borderRadius: radius.pill,
                      backgroundColor: sheetFillColor(pressed ? look.pressedFill : look.fill, theme.scheme),
                      transform: [{ scale }],
                    },
                  ]
                : { justifyContent: 'center' }
            }
          >
            {labelView}
          </View>
        );
      }}
    </Pressable>
  );
}
