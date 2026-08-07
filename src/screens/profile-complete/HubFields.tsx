import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Chip, Segment, Surface, Tag, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

// =============================================================================
// Hub building blocks — local to the complete-profile screen (deliberately
// NOT imported from profile-edit; same ExpandableCard visual pattern,
// separate ownership).
// =============================================================================

/** Left-to-right marker — keeps "3/18"-style fractions reading LTR in RTL. */
const LRM = '‎';

// -----------------------------------------------------------------------------
// HubAccordion — ExpandableCard variant with a filled-count badge.
// -----------------------------------------------------------------------------
export function HubAccordion({
  title,
  filled,
  total,
  initiallyOpen = false,
  children,
}: {
  title: string;
  filled: number;
  total: number;
  initiallyOpen?: boolean;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  const complete = filled >= total;
  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Pressable
        onPress={() => setOpen((s) => !s)}
        hitSlop={4}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
      >
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
            <Text variant="label" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {title.toUpperCase()}
            </Text>
            <Tag
              label={`${LRM}${filled}/${total}`}
              size="sm"
              tone={complete ? 'success' : 'neutral'}
            />
          </View>
          <Text variant="h2" weight="700" style={{ color: theme.accent }}>
            {open ? '−' : '+'}
          </Text>
        </View>
      </Pressable>
      {open ? <View style={{ marginTop: space[4], gap: space[5] }}>{children}</View> : null}
    </Surface>
  );
}

// -----------------------------------------------------------------------------
// EnumChipRow — single-select chip row for enum fields. Select-only (no
// deselect): the PATCH schema can't clear a value, so the UI never
// pretends it can.
// -----------------------------------------------------------------------------
export function EnumChipRow<T extends string>({
  label,
  values,
  value,
  onSelect,
  labelFor,
  ltrLabels = false,
}: {
  label: string;
  values: ReadonlyArray<T>;
  value: T | null;
  onSelect: (v: T) => void;
  labelFor: (v: T) => string;
  /** Verbatim-LTR option labels (blood types, clothing sizes). */
  ltrLabels?: boolean;
}) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="label" tone="secondary">
        {label}
      </Text>
      <View style={styles.chipWrap}>
        {values.map((v) => (
          <Chip
            key={v}
            label={ltrLabels ? `${LRM}${labelFor(v)}` : labelFor(v)}
            selected={value === v}
            size="sm"
            onPress={() => onSelect(v)}
          />
        ))}
      </View>
    </View>
  );
}

// -----------------------------------------------------------------------------
// EnumSegmentRow — exclusive segment for the 3-option enums.
// -----------------------------------------------------------------------------
export function EnumSegmentRow<T extends string>({
  label,
  values,
  value,
  onChange,
  labelFor,
}: {
  label: string;
  values: ReadonlyArray<T>;
  value: T | null;
  onChange: (v: T) => void;
  labelFor: (v: T) => string;
}) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="label" tone="secondary">
        {label}
      </Text>
      <Segment
        value={value}
        onChange={onChange}
        options={values.map((v) => ({ value: v, label: labelFor(v) }))}
      />
    </View>
  );
}

// -----------------------------------------------------------------------------
// ToggleRow — tri-state Yes/No selector.
// -----------------------------------------------------------------------------
// Deliberately NOT a Switch: a Switch renders `null` (never answered) and
// `false` ("no") identically, so a talent with no passport sees a control
// that already looks correct, moves on, and the field stays uncounted with
// no cue (review finding). Two exclusive chips make "unanswered" visibly
// distinct — neither pill is filled — and make "No" a real, counted answer.
// -----------------------------------------------------------------------------
export function ToggleRow({
  label,
  value,
  onChange,
  yesLabel,
  noLabel,
}: {
  label: string;
  value: boolean | null;
  onChange: (v: boolean) => void;
  yesLabel: string;
  noLabel: string;
}) {
  const options: ReadonlyArray<[boolean, string]> = [
    [true, yesLabel],
    [false, noLabel],
  ];
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: space[3],
      }}
    >
      <Text variant="body" tone="primary" weight="600" style={{ flex: 1 }}>
        {label}
      </Text>
      <View style={styles.answerRow}>
        {options.map(([answer, answerLabel]) => (
          <Chip
            key={String(answer)}
            label={answerLabel}
            selected={value === answer}
            size="sm"
            onPress={() => onChange(answer)}
            // The visible pill reads just "Yes" — screen readers need the
            // question it answers.
            accessibilityLabel={`${label} — ${answerLabel}`}
          />
        ))}
      </View>
    </View>
  );
}

// -----------------------------------------------------------------------------
// MultiChipRow — toggleable multi-select chips (fears / look changes).
// -----------------------------------------------------------------------------
export function MultiChipRow<T extends string>({
  label,
  helper,
  values,
  selected,
  onToggle,
  labelFor,
}: {
  label: string;
  helper?: string;
  values: ReadonlyArray<T>;
  selected: ReadonlyArray<T>;
  onToggle: (v: T) => void;
  labelFor: (v: T) => string;
}) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="label" tone="secondary">
        {label}
      </Text>
      {helper ? (
        <Text variant="caption" tone="tertiary">
          {helper}
        </Text>
      ) : null}
      <View style={styles.chipWrap}>
        {values.map((v) => (
          <Chip
            key={v}
            label={labelFor(v)}
            selected={selected.includes(v)}
            size="sm"
            onPress={() => onToggle(v)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  // `row` flips with the writing direction — no physical margins here.
  answerRow: { flexDirection: 'row', gap: space[2] },
});
