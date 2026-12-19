import type { Ref } from 'react';
import { View, type HostInstance } from 'react-native';

import { AlertGlyph } from '../icons/glyphs';
import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Button } from './Button';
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

export function FieldError({
  message,
  ref,
}: {
  message: string;
  /**
   * useFormErrors' `errorRef(field)` for a field with no text box: Submit
   * then moves screen-reader focus to this line, which says what is wrong.
   */
  ref?: Ref<HostInstance>;
}) {
  const theme = useTheme();
  return (
    <View
      ref={ref}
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
export function FieldFootnote({
  error,
  helper,
  errorRef,
}: {
  error?: string;
  helper?: string;
  errorRef?: Ref<HostInstance>;
}) {
  if (error) return <FieldError ref={errorRef} message={error} />;
  if (!helper) return null;
  return (
    <Text variant="footnote" tone="secondary">
      {helper}
    </Text>
  );
}

export function FormMessage({
  message,
  ref,
  action,
  tone = 'danger',
}: {
  message: string | null | undefined;
  /** useFormErrors' `messageRef()`, so a new message is scrolled into view. */
  ref?: Ref<HostInstance>;
  /**
   * One way out the message offers (Retry a failed load). Drawn beside the
   * words but outside the accessible alert, so VoiceOver reaches it as a
   * button of its own.
   */
  action?: { label: string; onPress: () => void };
  /**
   * `danger` (default): what went wrong. `notice`: a neutral line in the same
   * place ("If an account exists, we've sent a reset link") — chip fill,
   * primary ink, no alert mark.
   */
  tone?: 'danger' | 'notice';
}) {
  const theme = useTheme();
  if (!message) return null;
  const notice = tone === 'notice';
  return (
    <View
      ref={ref}
      collapsable={false}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[2],
        padding: space[3],
        borderRadius: radius.md,
        backgroundColor: notice ? theme.chip : theme.dangerSoft,
      }}
    >
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={message}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-start', gap: space[2] }}
      >
        {notice ? null : (
          <View style={{ paddingTop: GLYPH_NUDGE }}>
            <AlertGlyph size={GLYPH_SIZE + 2} color={theme.danger} />
          </View>
        )}
        <Text variant="subhead" tone={notice ? 'primary' : 'danger'} style={{ flex: 1 }}>
          {message}
        </Text>
      </View>
      {/* Small ghost button: 36 pt drawn, hit area padded to 44 pt. */}
      {action ? <Button label={action.label} variant="ghost" size="sm" onPress={action.onPress} /> : null}
    </View>
  );
}
