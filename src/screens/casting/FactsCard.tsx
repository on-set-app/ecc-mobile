import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DisclosureChevron, Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';

// =============================================================================
// FactsCard — the design's facts card on the producer casting screens
// (booking details, review project, a client link): one card, an optional
// head (a status chip, a title), then label-value rows with hairlines
// between them, the label muted and leading, the value strong and trailing.
//
//   <FactsCard head={<Tag label={status} tone="accent" />}>
//     <Fact label={t('…talent')} value={name} />
//     <Fact label={t('…role')} value={role} />
//   </FactsCard>
// =============================================================================

export function FactsCard({ head, children }: { head?: ReactNode; children: ReactNode }) {
  const theme = useTheme();
  // A Fact with no value is left out, so no hairline hangs under nothing.
  const rows = Children.toArray(children).filter(
    (child): child is ReactElement<{ value?: unknown }> =>
      isValidElement<{ value?: unknown }>(child) && (child.type !== Fact || Boolean(child.props.value)),
  );
  return (
    <Surface padding={4}>
      <Stack gap={2}>
        {head ? <Stack gap={2}>{head}</Stack> : null}
        <View>
          {rows.map((row, index) => (
            <View
              key={row.key ?? index}
              style={
                index < rows.length - 1
                  ? { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.border }
                  : undefined
              }
            >
              {row}
            </View>
          ))}
        </View>
      </Stack>
    </Surface>
  );
}

/**
 * One label-value row of a FactsCard. A missing value draws nothing. A row
 * that needs fixing (a submit blocker) says so in the danger ink and, with
 * `onPress`, leads to where it is fixed.
 */
export function Fact({
  label,
  value,
  tone,
  onPress,
  accessibilityHint,
}: {
  label: string;
  value: string | null | undefined;
  tone?: 'danger';
  onPress?: () => void;
  accessibilityHint?: string;
}) {
  const theme = useTheme();
  if (!value) return null;
  const style = {
    minHeight: size.factRow,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space[3],
    paddingVertical: space[2],
  };
  const body = (
    <>
      <Text variant="subhead" tone="secondary" style={{ flexShrink: 0, maxWidth: '45%' }}>
        {label}
      </Text>
      <Text variant="subhead" weight="600" tone={tone} align="end" style={{ flex: 1 }}>
        {value}
      </Text>
      {onPress ? <DisclosureChevron /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View accessible accessibilityLabel={`${label}, ${value}`} style={style}>
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}, ${value}`}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [style, pressed ? { backgroundColor: theme.pressedFill } : null]}
    >
      {body}
    </Pressable>
  );
}
