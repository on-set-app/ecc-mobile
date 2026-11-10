import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// ChecklistField — multi-select list of checkbox rows.
// -----------------------------------------------------------------------------
// For a short set the producer picks several of (dialects): one full-width
// row per option, ≥48pt tall, the whole row is the tap target. A `max` locks
// the unpicked rows once it is reached — they stay visible (so the producer
// sees what they'd have to drop) but read as disabled.
//
// ON-SET 2: an inset group (surface, radius 16, hairlines inset to the text,
// no outline around the group). Ink does the selecting: a checked box is an
// ink fill with a canvas tick; an empty box is the control outline. Label,
// helper and error use the same styles and spots as Input.
// =============================================================================

export interface ChecklistOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface ChecklistFieldProps<T extends string> {
  readonly label?: string;
  readonly helper?: string;
  readonly error?: string;
  readonly options: readonly ChecklistOption<T>[];
  readonly selected: ReadonlySet<T>;
  readonly onToggle: (value: T) => void;
  readonly max?: number;
}

const ROW_MIN_HEIGHT = 48;
const BOX_SIZE = 22;

export function ChecklistField<T extends string>({
  label,
  helper,
  error,
  options,
  selected,
  onToggle,
  max,
}: ChecklistFieldProps<T>) {
  const theme = useTheme();
  const atMax = max !== undefined && selected.size >= max;

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text variant="subhead" tone="secondary">
          {label}
        </Text>
      ) : null}
      <View
        style={{
          borderRadius: radius.lg,
          backgroundColor: theme.surface,
          overflow: 'hidden',
        }}
      >
        {options.map((option, index) => {
          const checked = selected.has(option.value);
          const disabled = !checked && atMax;
          return (
            <View key={option.value}>
              {index > 0 ? (
                <View
                  style={{
                    height: StyleSheet.hairlineWidth,
                    backgroundColor: theme.border,
                    marginStart: space[4] + BOX_SIZE + space[3],
                  }}
                />
              ) : null}
            <Pressable
              onPress={() => onToggle(option.value)}
              disabled={disabled}
              accessibilityRole="checkbox"
              accessibilityState={{ checked, disabled }}
              accessibilityLabel={option.label}
              style={({ pressed }) => ({
                minHeight: ROW_MIN_HEIGHT,
                flexDirection: 'row',
                alignItems: 'center',
                gap: space[3],
                paddingHorizontal: space[4],
                paddingVertical: space[2],
                backgroundColor: pressed && !disabled ? theme.pressedFill : 'transparent',
              })}
            >
              <View
                style={{
                  width: BOX_SIZE,
                  height: BOX_SIZE,
                  borderRadius: radius.xs,
                  borderWidth: checked ? 0 : 1.5,
                  borderColor: disabled ? theme.border : theme.borderControl,
                  backgroundColor: checked ? theme.text.primary : 'transparent',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {checked ? (
                  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                    <Path
                      d="M5 12.5 10 17.5 19 7"
                      stroke={theme.bg}
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </Svg>
                ) : null}
              </View>
              <Text variant="callout" tone={disabled ? 'tertiary' : 'primary'} style={{ flex: 1 }}>
                {option.label}
              </Text>
            </Pressable>
            </View>
          );
        })}
      </View>
      {error ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : helper ? (
        <Text variant="footnote" tone="secondary">
          {helper}
        </Text>
      ) : null}
    </View>
  );
}
