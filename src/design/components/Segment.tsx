import { Pressable, View } from 'react-native';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// Segment — exclusive toggle between a small set of options.
// -----------------------------------------------------------------------------
// ON-SET segmented control: theme.chip track (the third neutral) with 4px
// inner padding and pill radius; the active option is a theme.surface thumb
// lifted by a subtle theme.shadow.sm — no accent fill, the lift IS the
// selection signal.
// =============================================================================

const TRACK_PADDING = 4;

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
        borderRadius: radius.pill,
        backgroundColor: theme.chip,
        padding: TRACK_PADDING,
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
              borderRadius: radius.pill,
              backgroundColor: active ? theme.surface : 'transparent',
              alignItems: 'center',
              justifyContent: 'center',
              ...(active
                ? {
                    shadowColor: theme.shadow.sm,
                    shadowOpacity: 1,
                    shadowRadius: 3,
                    shadowOffset: { width: 0, height: 1 },
                    elevation: 1,
                  }
                : null),
            }}
          >
            {/* `compact` keeps the bounding box hugging the glyph so the
                segment tab centers optically inside its pill. */}
            <Text
              variant="label"
              tone={active ? 'primary' : 'secondary'}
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
