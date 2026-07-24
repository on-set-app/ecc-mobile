import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { motion, radius, space, typography } from '../tokens';
import { useTheme } from '../theme';
import { GlassSurface } from './Glass';
import { Text } from './Text';

// =============================================================================
// Toast — single-instance view. Owned by ToastProvider's queue.
//
// Visual: Liquid Glass surface (intensity="md") + 1px theme.danger overlay
// border + 8pt severity dot + bodySm message + decorative ✕ glyph. Tap
// anywhere on the surface to dismiss. Reduced-motion users get an opacity-
// only fallback (no translate/scale).
// =============================================================================

export type ToastSeverity = 'error' | 'warning' | 'info' | 'success';

export interface ToastViewProps {
  message: string;
  severity?: ToastSeverity;
  /** Visual stack position (0 = top of stack, the active toast). */
  stackIndex?: number;
  /** Whether this is the bottom-most visible toast (drives the +N more affordance separately). */
  onDismiss: () => void;
}

const STACK_OFFSETS: Array<{ translateY: number; scale: number; opacity: number }> = [
  { translateY: 0, scale: 1, opacity: 1 },
  { translateY: -6, scale: 0.96, opacity: 0.85 },
  { translateY: -12, scale: 0.92, opacity: 0.7 },
];

export function Toast({
  message,
  severity = 'error',
  stackIndex = 0,
  onDismiss,
}: ToastViewProps) {
  const theme = useTheme();
  const reduceMotion = useReducedMotion();
  // Enter animation — translateY + opacity + scale fade-in. Reduced-motion
  // users get an immediate snap-on to opacity 1 with no translate or scale,
  // matching the OS-level accessibility setting.
  const enter = useSharedValue(0);
  useEffect(() => {
    enter.value = reduceMotion
      ? 1
      : withTiming(1, {
          duration: motion.duration.base,
          easing: Easing.bezier(...motion.easing.emphasized),
        });
  }, [enter, reduceMotion]);

  const accent =
    severity === 'warning'
      ? theme.warning
      : severity === 'info'
        ? theme.accent
        : severity === 'success'
          ? theme.success
          : theme.danger;
  const tintBg =
    severity === 'warning'
      ? theme.scheme === 'dark'
        ? 'rgba(251, 146, 60, 0.10)'
        : 'rgba(180, 83, 9, 0.06)'
      : severity === 'info'
        ? 'transparent'
        : severity === 'success'
          ? theme.scheme === 'dark'
            ? 'rgba(61, 217, 203, 0.10)'
            : 'rgba(15, 118, 110, 0.06)'
          : theme.scheme === 'dark'
            ? 'rgba(248, 113, 113, 0.10)'
            : 'rgba(197, 48, 48, 0.06)';

  const slot = STACK_OFFSETS[Math.min(stackIndex, STACK_OFFSETS.length - 1)];

  // Combine the per-mount enter animation with the per-stack-position rest pose.
  // Under reduced motion the only visible change is opacity — no translate, no
  // scale — so the toast appears in place rather than sliding up.
  const animatedStyle = useAnimatedStyle(() => {
    if (reduceMotion) {
      return { opacity: enter.value * slot.opacity };
    }
    return {
      transform: [
        { translateY: slot.translateY + (1 - enter.value) * 24 },
        { scale: slot.scale * (0.96 + 0.04 * enter.value) },
      ],
      opacity: enter.value * slot.opacity,
    };
  });

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[
        {
          // 1px danger/warning border lives outside the GlassSurface so we can
          // tint the hairline without doubling the existing glass border.
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: accent,
          overflow: 'hidden',
        },
        animatedStyle,
      ]}
    >
      <GlassSurface radiusKey="lg" intensity="md" tintStrength="medium" sheen bordered={false}>
        {/* Severity-tint wash beneath the glass tint — what makes the
            toast read as "danger" without losing the liquid-glass feel. */}
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFillObject, { backgroundColor: tintBg }]}
        />
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          style={{
            minHeight: 56,
            paddingHorizontal: space[4],
            paddingVertical: space[3],
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <View
            style={{
              width: 8,
              height: 8,
              borderRadius: 4,
              backgroundColor: accent,
            }}
          />
          <Text
            variant="bodySm"
            tone="primary"
            weight="500"
            numberOfLines={3}
            ellipsizeMode="tail"
            style={{ flex: 1 }}
          >
            {message}
          </Text>
          <View
            accessibilityRole="button"
            style={{
              width: 24,
              height: 24,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text
              variant="body"
              tone="secondary"
              style={{
                fontSize: 18,
                lineHeight: typography.scale.body.lineHeight,
              }}
            >
              {'✕'}
            </Text>
          </View>
        </Pressable>
      </GlassSurface>
    </Animated.View>
  );
}
