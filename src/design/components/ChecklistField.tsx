import { Fragment } from 'react';
import { Pressable, StyleSheet, View, type HostInstance } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { AnimatedIcon, useSelectIconTrigger } from './AnimatedIcon';
import { FieldFootnote } from './FormErrors';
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
//
// Production round 2 (decision 12): `sections` splits the rows into titled
// groups (Egyptian dialects / Arabic dialects / Other), each its own inset
// group with a footnote header like ListGroup's; `max` counts across them.
// `appearance="plain"` drops the surface for a host that is already one (an
// open profile-edit section), keeping the rows and hairlines.
//
// Round 4 (E3): a box springs once when a press ticks it — not on mount, a
// re-render or untick (docs/design/motion-guideline.md).
// =============================================================================

export interface ChecklistOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface ChecklistSection<T extends string> {
  readonly key: string;
  /** Footnote header above the group; omit for an untitled group. */
  readonly title?: string;
  readonly options: readonly ChecklistOption<T>[];
}

interface ChecklistFieldBaseProps<T extends string> {
  readonly label?: string;
  readonly helper?: string;
  readonly error?: string;
  /** The error line, where screen-reader focus lands on Submit (useFormErrors' errorRef). */
  readonly errorRef?: (node: HostInstance | null) => void;
  readonly selected: ReadonlySet<T>;
  readonly onToggle: (value: T) => void;
  readonly max?: number;
  readonly appearance?: 'inset' | 'plain';
}

export type ChecklistFieldProps<T extends string> = ChecklistFieldBaseProps<T> &
  (
    | { readonly options: readonly ChecklistOption<T>[]; readonly sections?: never }
    | { readonly sections: readonly ChecklistSection<T>[]; readonly options?: never }
  );

const ROW_MIN_HEIGHT = 48;
const BOX_SIZE = 22;
const SINGLE_SECTION_KEY = 'all';

export function ChecklistField<T extends string>(props: ChecklistFieldProps<T>) {
  const { label, helper, error, errorRef, selected, onToggle, max, appearance = 'inset' } = props;
  const theme = useTheme();
  const atMax = max !== undefined && selected.size >= max;
  const sections: readonly ChecklistSection<T>[] =
    props.sections ?? [{ key: SINGLE_SECTION_KEY, options: props.options }];
  const inset = appearance === 'inset';

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <Text variant="subhead" tone="secondary">
          {label}
        </Text>
      ) : null}
      <View style={{ gap: inset ? space[4] : space[3] }}>
        {sections.map((section) => (
          <View key={section.key} style={{ gap: space[2] }}>
            {section.title ? (
              <Text
                variant="footnote"
                tone="secondary"
                accessibilityRole="header"
                style={{ paddingHorizontal: inset ? space[4] : 0 }}
              >
                {section.title}
              </Text>
            ) : null}
            <View
              style={
                inset
                  ? { borderRadius: radius.lg, backgroundColor: theme.surface, overflow: 'hidden' }
                  : null
              }
            >
              {section.options.map((option, index) => {
                const checked = selected.has(option.value);
                return (
                  <Fragment key={option.value}>
                    {index > 0 ? (
                      <View
                        style={{
                          height: StyleSheet.hairlineWidth,
                          backgroundColor: theme.border,
                          marginStart: (inset ? space[4] : 0) + BOX_SIZE + space[3],
                        }}
                      />
                    ) : null}
                    <ChecklistRow
                      label={option.label}
                      checked={checked}
                      disabled={!checked && atMax}
                      inset={inset}
                      onPress={() => onToggle(option.value)}
                    />
                  </Fragment>
                );
              })}
            </View>
          </View>
        ))}
      </View>
      <FieldFootnote error={error} helper={helper} errorRef={errorRef} />
    </View>
  );
}

function ChecklistRow({
  label,
  checked,
  disabled,
  inset,
  onPress,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  inset: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const selectMotion = useSelectIconTrigger(checked);
  return (
    <Pressable
      onPress={() => {
        selectMotion.arm();
        onPress();
      }}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      style={({ pressed }) => ({
        minHeight: ROW_MIN_HEIGHT,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: inset ? space[4] : 0,
        paddingVertical: space[2],
        backgroundColor: pressed && !disabled ? theme.pressedFill : 'transparent',
      })}
    >
      <AnimatedIcon
        trigger={selectMotion.trigger}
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
      </AnimatedIcon>
      <Text variant="callout" tone={disabled ? 'tertiary' : 'primary'} style={{ flex: 1 }}>
        {label}
      </Text>
    </Pressable>
  );
}
