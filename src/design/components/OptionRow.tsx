import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { AnimatedIcon, useSelectIconTrigger } from './AnimatedIcon';
import { Text } from './Text';

// =============================================================================
// OptionRow — selectable list row (radio semantics).
// -----------------------------------------------------------------------------
// ON-SET 2: white card on the canvas, radius 16, no outline at rest. Ink does
// the selecting: a selected row gets a 1.5 pt ink outline and a filled ink
// radio. State is never colour alone (outline + filled radio + a11y state).
// Round 4 (E3): the radio springs once when a press selects the row
// (docs/design/motion-guideline.md); a custom `trailing` does not move.
// =============================================================================

interface Props {
  title: string;
  subtitle?: string;
  selected?: boolean;
  onPress?: () => void;
  trailing?: React.ReactNode;
  /** Shown but not changeable (e.g. a locked choice); said to VoiceOver/TalkBack. */
  disabled?: boolean;
}

export function OptionRow({ title, subtitle, selected = false, onPress, trailing, disabled = false }: Props) {
  const theme = useTheme();
  const pressed = useSharedValue(0);
  const selectMotion = useSelectIconTrigger(selected);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.015 }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <View
        style={{
          backgroundColor: theme.surface,
          borderRadius: radius.lg,
          borderWidth: 1.5,
          borderColor: selected ? theme.text.primary : theme.surface,
          overflow: 'hidden',
        }}
      >
        <Pressable
          accessibilityRole="radio"
          accessibilityState={{ checked: selected, selected, disabled }}
          disabled={disabled}
          onPress={
            onPress && !disabled
              ? () => {
                  selectMotion.arm();
                  onPress();
                }
              : undefined
          }
          onPressIn={() => (pressed.value = withTiming(1, { duration: 80 }))}
          onPressOut={() => (pressed.value = withTiming(0, { duration: 140 }))}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
            minHeight: 52,
            paddingVertical: space[3],
            paddingHorizontal: space[4],
          }}
        >
          <View style={{ flex: 1 }}>
            <Text variant="rowTitle" tone="primary">
              {title}
            </Text>
            {subtitle ? (
              <Text variant="subhead" tone="secondary" style={{ marginTop: 2 }}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {trailing ?? (
            <AnimatedIcon
              trigger={selectMotion.trigger}
              style={{
                width: 24,
                height: 24,
                borderRadius: 12,
                borderWidth: selected ? 0 : 1.5,
                borderColor: theme.borderControl,
                backgroundColor: selected ? theme.text.primary : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {selected ? (
                <View
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 4,
                    backgroundColor: theme.bg,
                  }}
                />
              ) : null}
            </AnimatedIcon>
          )}
        </Pressable>
      </View>
    </Animated.View>
  );
}
