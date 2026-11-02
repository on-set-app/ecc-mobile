import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { motion, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// Toast — single-instance view. Owned by ToastProvider's queue.
//
// ON-SET flat card: opaque severity fill + soft shadow + 8pt severity dot +
// bodySm message + decorative ✕ glyph. Soft+ink pairs carry the severity:
//   success — successSoft fill + successInk text (never the raw green)
//   warning — warningSoft fill + warningInk text
//   error   — surface fill + 1px theme.danger border, danger dot
//   info    — surface fill + 1px theme.border, info-blue dot
// Tap anywhere on the card to dismiss. Reduced-motion users get an opacity-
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
  const { t } = useTranslation();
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

  const palette = (() => {
    switch (severity) {
      case 'success':
        return { bg: theme.successSoft, border: theme.successSoft, ink: theme.successInk, dot: theme.success };
      case 'warning':
        return { bg: theme.warningSoft, border: theme.warningSoft, ink: theme.warningInk, dot: theme.warning };
      case 'info':
        return { bg: theme.surface, border: theme.border, ink: theme.text.primary, dot: theme.info };
      case 'error':
      default:
        return { bg: theme.surface, border: theme.danger, ink: theme.text.primary, dot: theme.danger };
    }
  })();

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
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: palette.border,
          backgroundColor: palette.bg,
          shadowColor: theme.shadow.lg,
          shadowOpacity: 1,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 4,
        },
        animatedStyle,
      ]}
    >
      <Pressable
        onPress={onDismiss}
        accessibilityRole="button"
        accessibilityHint={t('common.dismiss')}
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
            backgroundColor: palette.dot,
          }}
        />
        <Text
          variant="bodySm"
          weight="500"
          numberOfLines={3}
          ellipsizeMode="tail"
          style={{ flex: 1, color: palette.ink }}
        >
          {message}
        </Text>
        {/* Decorative close mark. The whole toast is the one button —
            a second accessibilityRole="button" inside it rendered as a
            button nested in a button on web (invalid HTML). */}
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
          style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}
        >
          <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
            <Path d="M6 6l12 12M18 6L6 18" stroke={palette.ink} strokeWidth={2.2} strokeLinecap="round" />
          </Svg>
        </View>
      </Pressable>
    </Animated.View>
  );
}
