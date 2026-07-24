import { useRef } from 'react';
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { motion, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { GlassAccentFill, GlassSurface } from './Glass';
import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'ghost' | 'destructive';
type Size = 'sm' | 'md' | 'lg';

interface Props extends Omit<PressableProps, 'style' | 'children'> {
  label: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  fullWidth?: boolean;
  leadingIcon?: React.ReactNode;
}

const HEIGHTS: Record<Size, number> = { sm: 36, md: 44, lg: 52 };
const PADDING: Record<Size, number> = { sm: space[4], md: space[5], lg: space[6] };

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
  const onceRef = useRef(false);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.03 }],
    opacity: disabled ? 0.5 : 1 - pressed.value * 0.06,
  }));

  const h = HEIGHTS[size];
  const px = PADDING[size];

  const textTone: 'onAccent' | 'primary' =
    variant === 'primary' || variant === 'destructive' ? 'onAccent' : 'primary';
  const spinnerColor = textTone === 'onAccent' ? theme.accentContrast : theme.text.primary;

  const content = (
    <Pressable
      accessibilityRole="button"
      disabled={disabled || loading}
      onPressIn={(e) => {
        pressed.value = withTiming(1, { duration: motion.duration.instant });
        onceRef.current = true;
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        pressed.value = withTiming(0, { duration: motion.duration.fast });
        onPressOut?.(e);
      }}
      style={{
        height: h,
        paddingHorizontal: px,
        borderRadius: radius.pill,
        alignItems: 'center',
        justifyContent: 'center',
        flexDirection: 'row',
        gap: space[2],
      }}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={spinnerColor} />
      ) : (
        <>
          {leadingIcon ? <View>{leadingIcon}</View> : null}
          {/* numberOfLines+adjustsFontSizeToFit so long labels (e.g. AR translations
              of "Edit dates & location") shrink-to-fit instead of clipping when the
              Button is constrained (half-width, side-by-side, etc.). flexShrink lets
              the text node give space back to siblings instead of overflowing. */}
          {/* compact prop collapses lineHeight to fontSize so the label
              centers optically inside the button pill. Without compact,
              Cairo's lineHeight (≥1.25× fontSize) leaves the glyph
              floating above the visual middle. */}
          <Text
            variant={size === 'lg' ? 'h3' : 'body'}
            tone={textTone}
            weight="600"
            compact
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.85}
            style={{ flexShrink: 1, textAlign: 'center' }}
          >
            {label}
          </Text>
        </>
      )}
    </Pressable>
  );

  if (variant === 'primary' || variant === 'destructive') {
    const fillColor = variant === 'destructive' ? theme.danger : undefined;
    return (
      <Animated.View
        style={[
          animatedStyle,
          fullWidth && { alignSelf: 'stretch' },
          { borderRadius: radius.pill, overflow: 'hidden' },
        ]}
      >
        <View style={{ borderRadius: radius.pill, overflow: 'hidden' }}>
          {variant === 'destructive' ? (
            <View style={[StyleSheet.absoluteFillObject, { backgroundColor: fillColor }]} />
          ) : (
            <GlassAccentFill theme={theme} />
          )}
          {content}
        </View>
      </Animated.View>
    );
  }

  if (variant === 'secondary') {
    return (
      <Animated.View style={[animatedStyle, fullWidth && { alignSelf: 'stretch' }]}>
        <GlassSurface
          radiusKey="pill"
          intensity="sm"
          tintStrength="soft"
          sheen
          bordered
        >
          {content}
        </GlassSurface>
      </Animated.View>
    );
  }

  // ghost
  return (
    <Animated.View style={[animatedStyle, fullWidth && { alignSelf: 'stretch' }]}>
      {content}
    </Animated.View>
  );
}
