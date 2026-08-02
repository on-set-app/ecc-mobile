import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// OptionRow — selectable list row (radio semantics).
// -----------------------------------------------------------------------------
// ON-SET outlined card: theme.surface fill + 1px theme.border, radius 16.
// Selected state = 1.5px theme.accent border (the universal selection
// signal), radio dot fills with the accent.
// =============================================================================

interface Props {
  title: string;
  subtitle?: string;
  selected?: boolean;
  onPress?: () => void;
  trailing?: React.ReactNode;
}

export function OptionRow({ title, subtitle, selected = false, onPress, trailing }: Props) {
  const theme = useTheme();
  const pressed = useSharedValue(0);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.015 }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <View
        style={{
          backgroundColor: theme.surface,
          borderRadius: radius.md,
          borderWidth: selected ? 1.5 : 1,
          borderColor: selected ? theme.accent : theme.border,
          overflow: 'hidden',
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected }}
          onPress={onPress}
          onPressIn={() => (pressed.value = withTiming(1, { duration: 80 }))}
          onPressOut={() => (pressed.value = withTiming(0, { duration: 140 }))}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
            paddingVertical: space[4],
            paddingHorizontal: space[4],
          }}
        >
          <View style={{ flex: 1 }}>
            <Text variant="body" tone="primary" weight="600">
              {title}
            </Text>
            {subtitle ? (
              <Text variant="caption" tone="secondary" style={{ marginTop: 4 }}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {trailing ?? (
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: selected ? 0 : 1.5,
                borderColor: theme.border,
                backgroundColor: selected ? theme.accent : 'transparent',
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
                    backgroundColor: theme.accentContrast,
                  }}
                />
              ) : null}
            </View>
          )}
        </Pressable>
      </View>
    </Animated.View>
  );
}
