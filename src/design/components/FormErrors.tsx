import { View } from 'react-native';

import { AlertGlyph } from '../icons/glyphs';
import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// FieldError / FormMessage — the two places a form says what is wrong
// (production round 4, workstream F).
//
//   FieldError   under its field: the danger mark plus the words. The field
//                itself draws the red border; the mark and the words make
//                sure the error is never told by colour alone.
//   FormMessage  the one message tied to no field, in the page flow directly
//                above the primary button — never floating over it.
//
// Both are polite live regions, so a screen reader reads an error when it
// appears without stealing focus from the field being fixed.
// =============================================================================

const GLYPH_SIZE = 14;
/** Puts the glyph on the first line's centre for the footnote line height. */
const GLYPH_NUDGE = 2;

export function FieldError({ message }: { message: string }) {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={message}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[1] }}
    >
      <View style={{ paddingTop: GLYPH_NUDGE }}>
        <AlertGlyph size={GLYPH_SIZE} color={theme.danger} />
      </View>
      <Text variant="footnote" tone="danger" style={{ flex: 1 }}>
        {message}
      </Text>
    </View>
  );
}

/** Helper text, or the error in its place: one line under a field, never both. */
export function FieldFootnote({ error, helper }: { error?: string; helper?: string }) {
  if (error) return <FieldError message={error} />;
  if (!helper) return null;
  return (
    <Text variant="footnote" tone="secondary">
      {helper}
    </Text>
  );
}

export function FormMessage({ message }: { message: string | null | undefined }) {
  const theme = useTheme();
  if (!message) return null;
  return (
    <View
      accessible
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      accessibilityLabel={message}
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: space[2],
        padding: space[3],
        borderRadius: radius.md,
        backgroundColor: theme.dangerSoft,
      }}
    >
      <View style={{ paddingTop: GLYPH_NUDGE }}>
        <AlertGlyph size={GLYPH_SIZE + 2} color={theme.danger} />
      </View>
      <Text variant="subhead" tone="danger" style={{ flex: 1 }}>
        {message}
      </Text>
    </View>
  );
}
