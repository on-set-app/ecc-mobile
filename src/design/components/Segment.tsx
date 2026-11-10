import { Pressable, View } from 'react-native';

import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// Segment — exclusive toggle between a small set of options.
// -----------------------------------------------------------------------------
// ON-SET 2 / iOS segmented control: chip track with 3 pt inner padding and
// pill radius; the active option is a surface thumb with a hairline lift and
// ink label. No accent fill: the thumb IS the selection. Views of the same
// content only; top-level sections are tabs.
// =============================================================================

const TRACK_PADDING = 3;
// Track 36 pt (size-control-sm) = 30 pt thumb + 2×3 padding. N-7: each
// option's hit box is 48 pt; the extra height hangs over the track padding
// through a negative margin, so the control keeps its drawn size.
const THUMB_HEIGHT = 30;
const HIT_OVERHANG = (MIN_TOUCH_TARGET - THUMB_HEIGHT) / 2;

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  value: T | null;
  onChange: (value: T) => void;
  options: ReadonlyArray<Option<T>>;
  fullWidth?: boolean;
  /**
   * `equal` (default) splits the track evenly. `content` sizes each option
   * to its label, so one long label («في الانتظار») borrows room from short
   * ones instead of wrapping on a 320 px screen (N-10).
   */
  widths?: 'equal' | 'content';
}

export function Segment<T extends string>({
  value,
  onChange,
  options,
  fullWidth = true,
  widths = 'equal',
}: Props<T>) {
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
              ...(fullWidth
                ? widths === 'content'
                  ? { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' as const }
                  : { flex: 1 }
                : null),
              minHeight: MIN_TOUCH_TARGET,
              minWidth: MIN_TOUCH_TARGET,
              marginVertical: -HIT_OVERHANG,
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                minHeight: THUMB_HEIGHT,
                paddingVertical: space[1],
                paddingHorizontal: space[3],
                borderRadius: radius.pill,
                backgroundColor: active ? theme.segmentThumb : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                ...(active
                  ? {
                      shadowColor: '#000',
                      shadowOpacity: 0.12,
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
                variant="subhead"
                tone={active ? 'primary' : 'secondary'}
                weight={active ? '600' : '500'}
                compact
                numberOfLines={1}
              >
                {opt.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
