import { Pressable, StyleSheet, View } from 'react-native';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  value: T | null;
  onChange: (value: T) => void;
  options: ReadonlyArray<Option<T>>;
  fullWidth?: boolean;
}

export function Segment<T extends string>({ value, onChange, options, fullWidth = true }: Props<T>) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        borderRadius: radius.md,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: theme.border,
        backgroundColor: theme.surface,
        padding: 3,
        alignSelf: fullWidth ? 'stretch' : 'flex-start',
      }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(opt.value)}
            style={{
              flex: fullWidth ? 1 : undefined,
              paddingVertical: space[2],
              paddingHorizontal: space[4],
              borderRadius: radius.sm,
              backgroundColor: active ? theme.accent : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {/* `compact` keeps the bounding box hugging the glyph so the
                segment tab centers optically inside its pill. */}
            <Text
              variant="label"
              tone={active ? 'onAccent' : 'primary'}
              weight="600"
              compact
            >
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
