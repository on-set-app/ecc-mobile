import { useState } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';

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
    <Surface padding={4} radiusKey="lg" variant="solid">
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
// ToggleRow — label + Switch. `value === null` renders off but uncounted;
// the first flip makes the field explicit (true OR false both count).
// -----------------------------------------------------------------------------
export function ToggleRow({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean | null;
  onChange: (v: boolean) => void;
}) {
  const theme = useTheme();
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
      <Switch
        value={value === true}
        onValueChange={onChange}
        trackColor={{ false: theme.border, true: theme.accent }}
        accessibilityLabel={label}
      />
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
});
