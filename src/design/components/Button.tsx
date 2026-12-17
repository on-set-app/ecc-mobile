import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MIN_TOUCH_TARGET, motion, radius, size as controlSize, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// Button — ON-SET 2.
// -----------------------------------------------------------------------------
//   primary     — Slate Amber fill + ink label. One per screen (DESIGN.md).
//   secondary   — chip fill + ink label, no border.
//   tinted      — accentSoft fill + accentText label: a highlighted secondary
//                 action ("Request self-tape") that does not compete with the
//                 primary. `accentOutline` is its v1 name.
//   ghost       — text button: ink label, no fill, never underlined.
//   destructive — danger fill + dangerContrast label.
//   success     — success morph ("Saved"): successSoft fill + successInk.
//   apple       — Continue with Apple only (2026-12-17): Apple's HIG white
//                 button, appleFill + appleInk, with the appleEdge outline
//                 that marks it on the light canvas. Pass the Apple logo as
//                 `leadingIcon`.
//
// Heights: sm 36 (hit area padded to 48), md 50, lg 52 (the one bottom
// action). Label 17 semibold, 15 for sm. Radius 14 (concentric with 16 cards).
// Disabled is a state swap (chip fill + tertiary label), never an opacity fade.
// Press feedback starts on touch-down: scale 0.97 and the pressed fill.
// =============================================================================

type Variant =
  | 'primary'
  | 'secondary'
  | 'tinted'
  | 'ghost'
  | 'destructive'
  | 'success'
  | 'apple'
  /** @deprecated v1 name of `tinted`. */
  | 'accentOutline';
type Size = 'sm' | 'md' | 'lg';

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
  leadingIcon?: React.ReactNode;
}

const HEIGHTS: Record<Size, number> = {
  sm: controlSize.controlSm,
  md: controlSize.control,
  lg: controlSize.controlLg,
};
const PADDING: Record<Size, number> = { sm: space[4], md: space[5], lg: space[5] };

interface ButtonPalette {
  bg: string;
  pressedBg: string;
  ink: string;
  /** An outline, for a fill that could vanish into the canvas. */
  edge?: string;
}

/** The Apple button's outline width (HIG "white outline" style). */
const APPLE_EDGE_WIDTH = 1;

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  leadingIcon,
  disabled,
  onPressIn,
  onPressOut,
  ...rest
}: Props) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: reduceMotion ? 1 : 1 - pressed.value * 0.03 }],
  }));

  const h = HEIGHTS[size];
  const px = PADDING[size];
  const inactive = Boolean(disabled);

  const palette: ButtonPalette = (() => {
    if (inactive) {
      const bg = variant === 'ghost' ? 'transparent' : theme.chip;
      return { bg, pressedBg: bg, ink: theme.text.tertiary };
    }
    switch (variant) {
      case 'destructive':
        return { bg: theme.danger, pressedBg: theme.danger, ink: theme.dangerContrast };
      case 'success':
        return { bg: theme.successSoft, pressedBg: theme.successSoft, ink: theme.successInk };
      case 'apple':
        return {
          bg: theme.appleFill,
          pressedBg: theme.appleFillPressed,
          ink: theme.appleInk,
          edge: theme.appleEdge,
        };
      case 'secondary':
        return { bg: theme.chip, pressedBg: theme.pressedFill, ink: theme.text.primary };
      case 'tinted':
      case 'accentOutline':
        return { bg: theme.accentSoft, pressedBg: theme.accentSoft, ink: theme.accentText };
      case 'ghost':
        return { bg: 'transparent', pressedBg: theme.pressedFill, ink: theme.text.primary };
      case 'primary':
      default:
        return { bg: theme.accent, pressedBg: theme.accentPressed, ink: theme.accentContrast };
    }
  })();

  return (
    <Animated.View style={[animatedStyle, fullWidth && { alignSelf: 'stretch' }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: Boolean(disabled || loading), busy: loading }}
        disabled={disabled || loading}
        onPressIn={(e) => {
          pressed.value = withTiming(1, { duration: motion.duration.instant });
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          pressed.value = withTiming(0, { duration: motion.duration.fast });
          onPressOut?.(e);
        }}
        style={({ pressed: isPressed }) => ({
          minHeight: h,
          paddingHorizontal: px,
          paddingVertical: space[2],
          borderRadius: radius.button,
          backgroundColor: isPressed ? palette.pressedBg : palette.bg,
          ...(palette.edge ? { borderWidth: APPLE_EDGE_WIDTH, borderColor: palette.edge } : null),
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: space[2],
        })}
        hitSlop={h < MIN_TOUCH_TARGET ? (MIN_TOUCH_TARGET - h) / 2 : undefined}
        {...rest}
      >
        {loading ? (
          <ActivityIndicator size="small" color={palette.ink} />
        ) : (
          <>
            {leadingIcon ? <View>{leadingIcon}</View> : null}
            {/* One line; long translations shrink slightly instead of
                clipping when the button is constrained (half width). */}
            <Text
              variant={size === 'sm' ? 'label' : 'headline'}
              compact
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.85}
              style={{ flexShrink: 1, textAlign: 'center', color: palette.ink }}
            >
              {label}
            </Text>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}
