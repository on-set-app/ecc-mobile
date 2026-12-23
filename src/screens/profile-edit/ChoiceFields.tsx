import { StyleSheet, View } from 'react-native';

import { Chip, Segment, Text } from '@/src/design/components';
import { space } from '@/src/design/tokens';

// =============================================================================
// Choice fields of the Edit profile pages (Look & sizes, Work &
// experience): a single pick as chips or a segment, a Yes / No answer, and
// several picks as chips.
// =============================================================================

/** Left-to-right marker: keeps LTR labels (XS…XXL) reading LTR in RTL. */
const LRM = '‎';

// -----------------------------------------------------------------------------
// EnumChipRow — single-select chip row for enum fields. Select-only (no
// deselect): a picked answer is changed, never emptied.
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
  /** Verbatim-LTR option labels (clothing sizes). */
  ltrLabels?: boolean;
}) {
  return (
    <View style={{ gap: space[2] }}>
      <Text variant="subhead" tone="secondary">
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
      <Text variant="subhead" tone="secondary">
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
      <Text variant="callout" style={{ flex: 1 }}>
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
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
      {helper ? (
        <Text variant="footnote" tone="secondary">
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
