import { Pressable, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';
import { Text } from './Text';

// =============================================================================
// Segment — the segmented tabs (DESIGN.md, Shared parts): an exclusive choice
// between a few views of the same content ("All / Invited / Applied").
// -----------------------------------------------------------------------------
// A `chip` glass track, 3 pt inside it the selected option on a `button`
// glass thumb (its veil alone on the track's glass) with an ink label; the
// others muted. Each option's hit box is 48 pt; the extra height hangs over
// the track through a negative margin, so the control keeps its drawn size.
// =============================================================================

const TRACK_PADDING = 3;
const THUMB_HEIGHT = 36;
const HIT_OVERHANG = Math.max(0, (MIN_TOUCH_TARGET - THUMB_HEIGHT) / 2);
const THUMB_RADIUS = radius.segment - TRACK_PADDING - 1;

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  value: T | null;
  onChange: (value: T) => void;
  options: readonly Option<T>[];
  fullWidth?: boolean;
  /**
   * `equal` (default) splits the track evenly. `content` sizes each option
   * to its label, so one long label («في الانتظار») borrows room from short
   * ones instead of wrapping on a 320 pt screen.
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
  return (
    <MaterialSurface
      tone="chip"
      cornerRadius={radius.segment}
      style={{
        flexDirection: 'row',
        padding: TRACK_PADDING,
        gap: 2,
        alignSelf: fullWidth ? 'stretch' : 'flex-start',
      }}
    >
      {options.map((opt) => (
        <SegmentOption
          key={opt.value}
          label={opt.label}
          active={opt.value === value}
          onPress={() => onChange(opt.value)}
          layout={fullWidth ? widths : 'none'}
        />
      ))}
    </MaterialSurface>
  );
}

function SegmentOption({
  label,
  active,
  onPress,
  layout,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  layout: 'equal' | 'content' | 'none';
}) {
  const theme = useTheme();
  const press = usePressFeedback(THUMB_RADIUS);
  const text = (
    <Text variant="caption" tone={active ? 'primary' : 'secondary'} weight={active ? '700' : '500'} compact numberOfLines={1}>
      {label}
    </Text>
  );
  const thumb = {
    minHeight: THUMB_HEIGHT,
    paddingVertical: space[1],
    paddingHorizontal: space[3],
    alignItems: 'center',
    justifyContent: 'center',
  } as const;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      style={{
        ...(layout === 'content'
          ? { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' as const }
          : layout === 'equal'
            ? { flex: 1 }
            : null),
        minHeight: MIN_TOUCH_TARGET,
        minWidth: MIN_TOUCH_TARGET,
        marginVertical: -HIT_OVERHANG,
        justifyContent: 'center',
      }}
    >
      {({ pressed }) => (
        <Animated.View style={press.style}>
          {active ? (
            <MaterialSurface tone="button" fill={theme.segmentThumb} shadow="card" cornerRadius={THUMB_RADIUS} style={thumb}>
              {text}
              {press.layer}
            </MaterialSurface>
          ) : (
            <View
              style={[thumb, { borderRadius: THUMB_RADIUS, backgroundColor: pressed ? theme.pressedFill : 'transparent' }]}
            >
              {text}
              {press.layer}
            </View>
          )}
        </Animated.View>
      )}
    </Pressable>
  );
}
