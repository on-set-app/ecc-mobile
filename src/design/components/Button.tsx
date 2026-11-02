import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { motion, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// Button — ON-SET CTA language.
// -----------------------------------------------------------------------------
//   primary     — theme.accent fill + white label (the one violet CTA)
//   secondary   — surface fill + 1px theme.border outline
//   ghost       — no fill, primary-ink label
//   destructive — theme.danger fill + white label
//   success     — success-morph ("Saved ✓"): successSoft fill + successInk label
//   accentOutline — accentSoft fill + 1.5px accent border + accent label: a
//                 HIGHLIGHTED secondary action (e.g. "Request self-tape") that
//                 should stand out without competing with the one primary.
//
// DISABLED is a state swap (theme.chip fill + tertiary label), NOT an
// opacity fade — flat surfaces never go translucent.
// =============================================================================

type Variant =
  | 'primary'
  | 'secondary'
  | 'ghost'
  | 'destructive'
  | 'success'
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

// ON-SET CTA heights: 48–54 for the main sizes; sm stays compact for
// inline/tertiary actions.
const HEIGHTS: Record<Size, number> = { sm: 36, md: 48, lg: 54 };
// A compact button still needs a 44 pt touch area (HIG): the extra is hit slop.
const MIN_TOUCH = 44;
const PADDING: Record<Size, number> = { sm: space[4], md: space[5], lg: space[6] };

interface ButtonPalette {
  bg: string;
  ink: string;
  borderWidth: number;
  borderColor: string;
}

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
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.03 }],
    opacity: 1 - pressed.value * 0.06,
  }));

  const h = HEIGHTS[size];
  const px = PADDING[size];

  const palette: ButtonPalette = (() => {
    if (disabled) {
      // State swap, not opacity: chip fill + tertiary ink (ghost keeps no fill).
      return {
        bg: variant === 'ghost' ? 'transparent' : theme.chip,
        ink: theme.text.tertiary,
        borderWidth: 0,
        borderColor: 'transparent',
      };
    }
    switch (variant) {
      case 'destructive':
        return { bg: theme.danger, ink: theme.accentContrast, borderWidth: 0, borderColor: 'transparent' };
      case 'success':
        return { bg: theme.successSoft, ink: theme.successInk, borderWidth: 0, borderColor: 'transparent' };
      case 'secondary':
        return { bg: theme.surface, ink: theme.text.primary, borderWidth: 1, borderColor: theme.border };
      case 'accentOutline':
        return { bg: theme.accentSoft, ink: theme.accent, borderWidth: 1.5, borderColor: theme.accent };
      case 'ghost':
        return { bg: 'transparent', ink: theme.text.primary, borderWidth: 0, borderColor: 'transparent' };
      case 'primary':
      default:
        return { bg: theme.accent, ink: theme.accentContrast, borderWidth: 0, borderColor: 'transparent' };
    }
  })();

  return (
    <Animated.View style={[animatedStyle, fullWidth && { alignSelf: 'stretch' }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: Boolean(disabled || loading) }}
        disabled={disabled || loading}
        onPressIn={(e) => {
          pressed.value = withTiming(1, { duration: motion.duration.instant });
          onPressIn?.(e);
        }}
        onPressOut={(e) => {
          pressed.value = withTiming(0, { duration: motion.duration.fast });
          onPressOut?.(e);
        }}
        style={{
          height: h,
          paddingHorizontal: px,
          borderRadius: radius.md,
          backgroundColor: palette.bg,
          borderWidth: palette.borderWidth,
          borderColor: palette.borderColor,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: space[2],
        }}
        hitSlop={h < MIN_TOUCH ? (MIN_TOUCH - h) / 2 : undefined}
        {...rest}
      >
        {loading ? (
          <ActivityIndicator size="small" color={palette.ink} />
        ) : (
          <>
            {leadingIcon ? <View>{leadingIcon}</View> : null}
            {/* numberOfLines+adjustsFontSizeToFit so long labels (e.g. AR translations
                of "Edit dates & location") shrink-to-fit instead of clipping when the
                Button is constrained (half-width, side-by-side, etc.). flexShrink lets
                the text node give space back to siblings instead of overflowing. */}
            {/* compact prop collapses lineHeight to fontSize so the label
                centers optically inside the button. Without compact,
                Cairo's lineHeight (≥1.25× fontSize) leaves the glyph
                floating above the visual middle. */}
            <Text
              variant={size === 'lg' ? 'h3' : 'body'}
              weight="600"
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
