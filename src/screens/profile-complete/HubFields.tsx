import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Chip, Segment, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, size, space } from '@/src/design/tokens';

// =============================================================================
// Hub building blocks — local to the complete-profile screen (deliberately
// NOT imported from profile-edit; same ExpandableCard visual pattern,
// separate ownership).
// =============================================================================

/** Left-to-right marker — keeps "3/18"-style fractions reading LTR in RTL. */
const LRM = '‎';

// -----------------------------------------------------------------------------
// HubAccordion — a card holding one group of fields. Header: headline title,
// the filled count as plain text ("3 of 18"), a chevron. Sentence case, no
// small caps, no count tag, no +/− glyphs.
// -----------------------------------------------------------------------------
export function HubAccordion({
  title,
  filled,
  total,
  initiallyOpen = false,
  forceOpen = false,
  children,
}: {
  title: string;
  filled: number;
  total: number;
  initiallyOpen?: boolean;
  /** Opens the group when it turns true: a field inside has an error to show (round 4, F). */
  forceOpen?: boolean;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [open, setOpen] = useState(initiallyOpen || forceOpen);
  // Adjusted while rendering (React's pattern for reacting to a prop).
  const [wasForced, setWasForced] = useState(forceOpen);
  if (forceOpen !== wasForced) {
    setWasForced(forceOpen);
    if (forceOpen) setOpen(true);
  }
  const countLabel = t('hub.progressOf', {
    defaultValue: '{{filled}} of {{total}}',
    filled,
    total,
  });
  return (
    <Surface padding={0}>
      <Pressable
        onPress={() => setOpen((s) => !s)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${title}, ${countLabel}`}
        style={({ pressed }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[3],
          minHeight: size.row,
          paddingHorizontal: space[4],
          paddingVertical: space[3],
          borderRadius: radius.lg,
          backgroundColor: pressed ? theme.pressedFill : 'transparent',
        })}
      >
        <Text variant="headline" style={{ flex: 1 }} accessibilityRole="header">
          {title}
        </Text>
        <Text variant="footnote" tone="secondary" tabular>
          {countLabel}
        </Text>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
            <Path
              d="M6 9 L12 15 L18 9"
              stroke={theme.text.tertiary}
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: space[4], paddingBottom: space[5], paddingTop: space[1], gap: space[5] }}>
          {children}
        </View>
      ) : null}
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
