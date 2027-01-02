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

import { MaterialSurface, useCapsuleRadius } from '@/components/ui/chrome-material';

import { motion, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// Toast — single-instance view. Owned by ToastProvider's queue.
//
// A glass capsule (the `toast` tone: Liquid Glass under a thin veil, ink
// text; its opaque twin with the float shadow where glass is not drawn),
// min 50 high — the same in every severity, so a toast reads as one quiet
// system voice. Only an error gets a mark: a danger
// dot before the message (never colour alone: the words say what failed).
// Tap the message to dismiss; an optional trailing action (Undo) sits beside it. Reduced-motion users get an opacity-
// only fallback (no translate/scale).
// =============================================================================

const TOAST_MIN_HEIGHT = 50;

export type ToastSeverity = 'error' | 'warning' | 'info' | 'success';

/** One trailing text action (Undo, Open). The toast closes after it runs. */
export interface ToastAction {
  label: string;
  onPress: () => void;
}

export interface ToastViewProps {
  message: string;
  severity?: ToastSeverity;
  /** Visual stack position (0 = top of stack, the active toast). */
  stackIndex?: number;
  action?: ToastAction;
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
  action,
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

  const capsule = useCapsuleRadius(TOAST_MIN_HEIGHT);
  const palette = {
    ink: theme.text.primary,
    dot: severity === 'error' ? theme.tally : null,
  };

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
      style={animatedStyle}
    >
      <MaterialSurface
        tone="toast"
        shadow="float"
        cornerRadius={capsule.cornerRadius}
        onLayout={capsule.onLayout}
        style={{ flexDirection: 'row', alignItems: 'stretch' }}
      >
        {/* The message area is the dismiss button; the action is its sibling,
            never nested inside it (a button in a button is invalid on web and
            VoiceOver would read them as one element). */}
        <Pressable
          onPress={onDismiss}
          accessibilityRole="button"
          accessibilityHint={t('common.dismiss')}
          style={{
            flex: 1,
            minHeight: TOAST_MIN_HEIGHT,
            paddingStart: space[4],
            paddingEnd: action ? space[2] : space[4],
            paddingVertical: space[3],
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          {palette.dot ? (
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: palette.dot,
              }}
            />
          ) : null}
          <Text
            variant="subhead"
            weight="500"
            numberOfLines={3}
            ellipsizeMode="tail"
            style={{ flex: 1, color: palette.ink }}
          >
            {message}
          </Text>
          {action ? null : (
            // Decorative close mark; the whole message area is the button.
            <View
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}
            >
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                <Path d="M6 6l12 12M18 6L6 18" stroke={palette.ink} strokeWidth={2.2} strokeLinecap="round" />
              </Svg>
            </View>
          )}
        </Pressable>
        {action ? (
          <Pressable
            onPress={() => {
              action.onPress();
              onDismiss();
            }}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            hitSlop={{ top: 4, bottom: 4 }}
            style={({ pressed }) => ({
              minHeight: TOAST_MIN_HEIGHT,
              minWidth: 44,
              paddingHorizontal: space[4],
              alignItems: 'center',
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text variant="subhead" weight="600" style={{ color: palette.ink }}>
              {action.label}
            </Text>
          </Pressable>
        ) : null}
      </MaterialSurface>
    </Animated.View>
  );
}
