import { useCallback, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated from 'react-native-reanimated';

import { MaterialSurface } from '@/components/ui/chrome-material';

import { segmentLayout, SegmentWidthModes } from '../segment-layout';
import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { usePressFeedback } from './Ripple';
import { Text } from './Text';

// =============================================================================
// Segment — the segmented tabs (DESIGN.md, Shared parts): an exclusive choice
// between a few views of the same content ("All / Invited / Applied").
// -----------------------------------------------------------------------------
// A plain `chip` track, 3 pt inside it the selected option on a plain
// `button` thumb with an ink label; the others muted. Content, so opaque in
// every material. Each option's hit box is 48 pt; the extra height hangs over
// the track through a negative margin, so the control keeps its drawn size.
//
// No label is ever cut: by default the options share the track evenly while
// every label fits its share, and size to their labels when one would not
// (src/design/segment-layout.ts). The labels are measured, at the selected
// weight, in a hidden copy laid out beside the track, so the choice follows
// the language, the screen width and Dynamic Type.
// =============================================================================

const TRACK_PADDING = 3;
const OPTION_GAP = 2;
const OPTION_INSET = space[3];
const OPTION_TIGHT_INSET = space[2];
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
   * `auto` (default) splits the track evenly while every label fits its
   * share, and sizes each option to its label when one would be cut.
   * `content` always sizes to the labels, so one long label («في الانتظار»)
   * borrows room from short ones. `equal` always splits evenly.
   */
  widths?: 'auto' | 'equal' | 'content';
}

export function Segment<T extends string>({
  value,
  onChange,
  options,
  fullWidth = true,
  widths = 'auto',
}: Props<T>) {
  const measures = fullWidth && widths !== 'equal';
  const [trackWidth, setTrackWidth] = useState(0);
  const [labelWidths, setLabelWidths] = useState<Record<string, number>>({});
  const onTrackLayout = useCallback((e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.width;
    setTrackWidth((prev) => (Math.abs(prev - next) < 0.5 ? prev : next));
  }, []);
  const onLabelLayout = useCallback((label: string, width: number) => {
    setLabelWidths((prev) => (Math.abs((prev[label] ?? 0) - width) < 0.5 ? prev : { ...prev, [label]: width }));
  }, []);

  const fit = segmentLayout({
    trackWidth,
    labelWidths: options.map((opt) => labelWidths[opt.label] ?? 0),
    padding: TRACK_PADDING,
    gap: OPTION_GAP,
    inset: OPTION_INSET,
    tightInset: OPTION_TIGHT_INSET,
    minOption: MIN_TOUCH_TARGET,
  });
  const layout: OptionLayout = !fullWidth
    ? 'none'
    : widths === 'auto'
      ? fit.widths
      : widths;

  return (
    <MaterialSurface
      tone="chip"
      cornerRadius={radius.segment}
      onLayout={measures ? onTrackLayout : undefined}
      style={{
        flexDirection: 'row',
        padding: TRACK_PADDING,
        gap: OPTION_GAP,
        alignSelf: fullWidth ? 'stretch' : 'flex-start',
      }}
    >
      {options.map((opt) => (
        <SegmentOption
          key={opt.value}
          label={opt.label}
          active={opt.value === value}
          onPress={() => onChange(opt.value)}
          layout={layout}
          inset={measures ? fit.inset : OPTION_INSET}
        />
      ))}
      {measures ? <LabelMeasures labels={options.map((opt) => opt.label)} onMeasure={onLabelLayout} /> : null}
    </MaterialSurface>
  );
}

type OptionLayout = 'equal' | 'content' | 'none';

function SegmentLabel({ label, active }: { label: string; active: boolean }) {
  return (
    <Text variant="caption" tone={active ? 'primary' : 'secondary'} weight={active ? '700' : '500'} compact numberOfLines={1}>
      {label}
    </Text>
  );
}

/**
 * The labels laid out unseen, each at its natural width and at the selected
 * (widest) weight, so the track knows whether an even share would cut one.
 */
function LabelMeasures({ labels, onMeasure }: { labels: string[]; onMeasure: (label: string, width: number) => void }) {
  return (
    <View
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      aria-hidden
      style={{ position: 'absolute', top: 0, start: 0, opacity: 0, alignItems: 'flex-start' }}
    >
      {labels.map((label) => (
        <View key={label} onLayout={(e) => onMeasure(label, e.nativeEvent.layout.width)}>
          <SegmentLabel label={label} active />
        </View>
      ))}
    </View>
  );
}

function SegmentOption({
  label,
  active,
  onPress,
  layout,
  inset,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  layout: OptionLayout;
  inset: number;
}) {
  const theme = useTheme();
  const press = usePressFeedback(THUMB_RADIUS);
  const text = <SegmentLabel label={label} active={active} />;
  const thumb = {
    minHeight: THUMB_HEIGHT,
    paddingVertical: space[1],
    paddingHorizontal: inset,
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
        ...(layout === SegmentWidthModes.Content
          ? { flexGrow: 1, flexShrink: 1, flexBasis: 'auto' as const }
          : layout === SegmentWidthModes.Equal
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
