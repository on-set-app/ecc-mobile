import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type HostInstance, type TextInputInstance } from 'react-native';

import { FieldFootnote, Input, OptionRow, Stack, Text } from '@/src/design/components';
import type { RoleAgeGroup } from '@/src/shared/enums';

// =============================================================================
// Role builder form pieces — the section heading, the label anatomy for a
// non-text field, and the min–max pair age, height and weight share
// (production round 2, decision 14: the look uses the same two boxes as age).
// =============================================================================

/** A section heading: headline, sentence case, no eyebrow (DESIGN.md). */
export function SectionTitle({ label }: { label: string }) {
  return (
    <Text variant="headline" accessibilityRole="header">
      {label}
    </Text>
  );
}

/**
 * A min–max pair (age, height, weight): two numeric boxes side by side under
 * one label, From and To. Each box carries its own error; an empty box is an
 * open side.
 */
export function RangeField({
  label,
  helper,
  min,
  max,
  minError,
  maxError,
  onChangeMin,
  onChangeMax,
  minRef,
  maxRef,
  onBlurMin,
  onBlurMax,
}: {
  label: string;
  helper?: string;
  min: string;
  max: string;
  minError?: string;
  maxError?: string;
  onChangeMin: (value: string) => void;
  onChangeMax: (value: string) => void;
  /** Form-errors hooks (round 4, F): the boxes as focus targets, and leaving each. */
  minRef?: (node: TextInputInstance | null) => void;
  maxRef?: (node: TextInputInstance | null) => void;
  onBlurMin?: () => void;
  onBlurMax?: () => void;
}) {
  const { t } = useTranslation();
  const fromLabel = t('projects.role.ageMinPlaceholder');
  const toLabel = t('projects.role.ageMaxPlaceholder');
  return (
    <FieldBlock label={label} helper={helper}>
      <Stack direction="row" gap={3}>
        <View style={{ flex: 1 }}>
          <Input
            placeholder={fromLabel}
            accessibilityLabel={`${label}: ${fromLabel}`}
            value={min}
            onChangeText={onChangeMin}
            ref={minRef}
            onBlur={onBlurMin}
            keyboardType="number-pad"
            error={minError}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Input
            placeholder={toLabel}
            accessibilityLabel={`${label}: ${toLabel}`}
            value={max}
            onChangeText={onChangeMax}
            ref={maxRef}
            onBlur={onBlurMax}
            keyboardType="number-pad"
            error={maxError}
          />
        </View>
      </Stack>
    </FieldBlock>
  );
}

/** A non-text field (chips, segment, paired inputs) with Input's label anatomy. */
export function FieldBlock({
  label,
  helper,
  error,
  fieldRef,
  errorRef,
  children,
}: {
  /** Omitted when a section title above already names the field. */
  label?: string;
  helper?: string;
  error?: string;
  /** The block as a form field's scroll and focus target (round 4, F). */
  fieldRef?: (node: HostInstance | null) => void;
  /** The error line, where screen-reader focus lands on Submit (useFormErrors' errorRef). */
  errorRef?: (node: HostInstance | null) => void;
  children: ReactNode;
}) {
  return (
    <View ref={fieldRef} collapsable={false} style={{ gap: 6 }}>
      {label ? (
        <Text variant="subhead" tone="secondary">
          {label}
        </Text>
      ) : null}
      {children}
      <FieldFootnote error={error} helper={helper} errorRef={errorRef} />
    </View>
  );
}

/**
 * B7: who a role is for, while the guardian switch is on (the editor passes
 * no options otherwise and this draws nothing). A role for minors adds the
 * note that minors apply only through their guardian.
 */
export function AgeGroupField({
  options,
  value,
  onChange,
  disabled,
}: {
  options: readonly RoleAgeGroup[];
  value: RoleAgeGroup;
  onChange: (group: RoleAgeGroup) => void;
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  if (options.length === 0) return null;
  return (
    <FieldBlock
      label={t('projects.role.ageGroupLabel')}
      helper={value === 'KID' ? t('projects.role.ageGroupKidNote') : undefined}
    >
      <Stack gap={2} accessibilityRole="radiogroup">
        {options.map((group) => (
          <OptionRow
            key={group}
            title={t(`projects.role.ageGroupOptions.${group}`)}
            selected={value === group}
            disabled={disabled}
            onPress={() => onChange(group)}
          />
        ))}
      </Stack>
    </FieldBlock>
  );
}
