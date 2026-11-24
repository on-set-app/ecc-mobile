import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { Input, Stack, Text } from '@/src/design/components';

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
}: {
  label: string;
  helper?: string;
  min: string;
  max: string;
  minError?: string;
  maxError?: string;
  onChangeMin: (value: string) => void;
  onChangeMax: (value: string) => void;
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
  children,
}: {
  label: string;
  helper?: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
      {children}
      {error ? (
        <Text variant="footnote" tone="danger">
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
