import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';
import { sectionOpensOnReveal } from '@/src/lib/form-errors';

// =============================================================================
// EditSection — one ROW of the edit-profile hub (P-02). The hub is a single
// inset grouped list (wrap the sections in <ListGroup>): each row names a
// section with a one-line summary and a disclosure chevron; tapping it opens
// the section's fields inline, inside the same group, under a hairline.
// Replaces v1's stack of separate outlined accordion cards (HIG audit #10:
// "no card around every section").
// =============================================================================

interface Props {
  readonly title: string;
  readonly summary: string;
  readonly children: ReactNode;
  /** Mount expanded (deep-links like `?section=gallery`). */
  readonly initiallyOpen?: boolean;
  /** A field inside has an error on screen (round 4, F). */
  readonly errorInside?: boolean;
  /**
   * The form's reveal count (useFormErrors' `reveals`). Each new Submit or
   * refusal opens the section again when `errorInside`, even if the user
   * closed it since the last one.
   */
  readonly reveals?: number;
}

export function EditSection({
  title,
  summary,
  children,
  initiallyOpen = false,
  errorInside = false,
  reveals = 0,
}: Props) {
  const theme = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  // Adjusted while rendering (React's pattern for reacting to a prop).
  const [seenReveals, setSeenReveals] = useState(reveals);
  if (seenReveals !== reveals) {
    setSeenReveals(reveals);
    if (sectionOpensOnReveal(seenReveals, reveals, errorInside)) setOpen(true);
  }

  return (
    <View>
      <Pressable
        onPress={() => setOpen((s) => !s)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={summary ? `${title}, ${summary}` : title}
        style={({ pressed }) => [
          {
            minHeight: size.row,
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
            paddingHorizontal: space[4],
            paddingVertical: space[3],
          },
          pressed && { backgroundColor: theme.pressedFill },
        ]}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="rowTitle">{title}</Text>
          {summary ? (
            <Text variant="subhead" tone="secondary" numberOfLines={open ? undefined : 1}>
              {summary}
            </Text>
          ) : null}
        </View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={open ? { transform: [{ rotate: '180deg' }] } : undefined}
        >
          <Svg width={14} height={8} viewBox="0 0 14 8">
            <Path
              d="M1 1l6 6 6-6"
              stroke={theme.text.tertiary}
              strokeWidth={2}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      </Pressable>
      {open ? (
        <View
          style={{
            borderTopWidth: StyleSheet.hairlineWidth,
            borderTopColor: theme.border,
            padding: space[4],
            gap: space[4],
          }}
        >
          {children}
        </View>
      ) : null}
    </View>
  );
}

/** Footnote label above a chip group inside a section (sentence case). */
export function FieldLabel({ children, trailing }: { children: string; trailing?: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space[3] }}>
      <Text variant="footnote" tone="secondary" style={{ flex: 1 }}>
        {children}
      </Text>
      {trailing ? (
        <Text variant="footnote" tone="tertiary">
          {trailing}
        </Text>
      ) : null}
    </View>
  );
}
