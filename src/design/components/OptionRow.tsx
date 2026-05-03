import { Pressable, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { GlassSurface } from './Glass';
import { Text } from './Text';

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
      <GlassSurface
        radiusKey="lg"
        intensity="md"
        tintStrength={selected ? 'strong' : 'medium'}
        sheen
        bordered
        accentGlow={selected}
        style={selected ? { borderColor: theme.accent, borderWidth: 1 } : undefined}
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
      </GlassSurface>
    </Animated.View>
  );
}
