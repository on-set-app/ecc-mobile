import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';

// =============================================================================
// Building blocks of the talent profile's tab content (ProfileOverview,
// ProfileActing, ProfileCommercial, ProfileModeling boards). All solid:
// glass stays on the floating controls (DESIGN.md, Materials).
//   ProfileSection — a titled block, title 2, with the owner's "Edit".
//   ProfileCard    — the white card a block's content sits in.
//   InfoPills      — read-only pills (skills, look changes, model kinds).
//                    Not Chips: chips are tappable filters (DESIGN.md).
//   EmptyPrompt    — the owner's empty state: one line and one way to fill it.
// =============================================================================

export interface SectionAction {
  readonly onPress: () => void;
  /** Spoken label, e.g. "Edit skills". */
  readonly accessibilityLabel: string;
}

export function ProfileSection({
  title,
  edit,
  children,
}: {
  readonly title: string;
  /** The owner's "Edit" at the trailing end of the title row. */
  readonly edit?: SectionAction;
  readonly children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <View style={{ gap: space[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
        <Text variant="title2" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </Text>
        {edit ? (
          <Pressable
            onPress={edit.onPress}
            accessibilityRole="button"
            accessibilityLabel={edit.accessibilityLabel}
            style={({ pressed }) => ({
              minHeight: MIN_TOUCH_TARGET,
              minWidth: MIN_TOUCH_TARGET,
              alignItems: 'flex-end',
              justifyContent: 'center',
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <Text variant="label" tone="accent">
              {t('profile.editShort')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function ProfileCard({ children }: { readonly children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        backgroundColor: theme.surface,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[3],
      }}
    >
      {children}
    </View>
  );
}

export type InfoPillTone = 'neutral' | 'accent';

export function InfoPills({
  labels,
  tone = 'neutral',
}: {
  readonly labels: readonly string[];
  readonly tone?: InfoPillTone;
}) {
  const theme = useTheme();
  const bg = tone === 'accent' ? theme.accentSoft : theme.chip;
  const ink = tone === 'accent' ? theme.accentText : theme.text.primary;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
      {labels.map((label, index) => (
        <View
          key={`${label}-${index}`}
          style={{
            paddingHorizontal: space[3],
            paddingVertical: space[2],
            borderRadius: radius.pill,
            backgroundColor: bg,
          }}
        >
          <Text variant="label" style={{ color: ink }}>
            {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** A dashed slot: what is missing, and the one action that fills it. */
export function EmptyPrompt({
  message,
  actionLabel,
  onPress,
}: {
  readonly message: string;
  readonly actionLabel: string;
  /** No button while there is no editor for it yet: the line alone. */
  readonly onPress: (() => void) | undefined;
}) {
  const theme = useTheme();
  return (
    <View
      style={{
        borderWidth: StyleSheet.hairlineWidth * 3,
        borderStyle: 'dashed',
        borderColor: theme.borderControl,
        borderRadius: radius.lg,
        padding: space[4],
        gap: space[3],
        alignItems: 'flex-start',
      }}
    >
      <Text variant="subhead" tone="secondary">
        {message}
      </Text>
      {onPress ? <Button label={actionLabel} variant="secondary" size="sm" onPress={onPress} /> : null}
    </View>
  );
}

/** A row's trailing "Add" for an empty fact the owner can fill in. */
export function AddValue() {
  const { t } = useTranslation();
  return (
    <Text variant="callout" weight="600" tone="accent">
      {t('profile.measure.add')}
    </Text>
  );
}
