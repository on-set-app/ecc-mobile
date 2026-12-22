import type { Ref } from 'react';
import { Pressable, View, type HostInstance } from 'react-native';

import { FieldError, Text, TickMark, useTickMotion } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { consentPlainSentence, consentSentenceRuns, type ConsentLink } from '@/src/lib/consent-sentence';

// =============================================================================
// ConsentCheckbox — the one sign-up consent tick (Create account, 2026-12-22):
// "I'm 18 or older and I agree to the Terms and the Privacy Policy.", with
// both documents tappable. The sentence is one copy key with the documents
// marked in it (src/lib/consent-sentence.ts).
// -----------------------------------------------------------------------------
// The box is its own 44 pt control, named with the whole sentence; tapping
// the sentence ticks it too. The two links are separate controls, so a
// screen reader reaches box, Terms and Privacy one by one. Same box as
// ChecklistField and TickBox (TickMark). The box springs once when a press
// ticks it, while motion is allowed. Its error is the field's one message,
// directly under it (FieldError), never a form message as well.
// =============================================================================

const BOX_CELL = {
  width: MIN_TOUCH_TARGET,
  minHeight: MIN_TOUCH_TARGET,
  alignItems: 'flex-start',
  justifyContent: 'center',
} as const;

interface ConsentProps {
  checked: boolean;
  onToggle: () => void;
  /** The sentence with `<terms>…</terms>` and `<privacy>…</privacy>` marked. */
  sentence: string;
  onOpen: (doc: ConsentLink) => void;
  /** The tick's one message (useFormErrors' `errorFor`). */
  error?: string;
  /** useFormErrors' `errorRef(field)`: screen-reader focus lands on the message. */
  errorRef?: Ref<HostInstance>;
  /** useFormErrors' `fieldRef(field)`: the scroll target. */
  fieldRef?: Ref<HostInstance>;
}

export function ConsentCheckbox({ checked, onToggle, sentence, onOpen, error, errorRef, fieldRef }: ConsentProps) {
  const theme = useTheme();
  const linkStyle = { color: theme.text.primary } as const;
  const selectMotion = useTickMotion(checked);
  const toggle = () => {
    selectMotion.arm();
    onToggle();
  };

  return (
    <View ref={fieldRef} collapsable={false} style={{ gap: space[1] }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[1] }}>
        <Pressable
          onPress={toggle}
          // E2E (e2e/flows): the box's name is the whole sentence, which its text shares.
          testID="signup-consent"
          accessibilityRole="checkbox"
          accessibilityLabel={consentPlainSentence(sentence)}
          accessibilityState={{ checked }}
          aria-checked={checked}
          hitSlop={4}
          style={BOX_CELL}
        >
          <TickMark checked={checked} trigger={selectMotion.trigger} />
        </Pressable>
        <View style={{ flex: 1, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}>
          {/* Links are ink semibold, never underlined, never amber text. */}
          <Text variant="subhead" tone="secondary" onPress={toggle}>
            {consentSentenceRuns(sentence).map((run, i) =>
              run.kind === 'text' ? (
                run.text
              ) : (
                <Text
                  key={i}
                  variant="subhead"
                  weight="600"
                  style={linkStyle}
                  onPress={() => onOpen(run.kind as ConsentLink)}
                  accessibilityRole="link"
                >
                  {run.text}
                </Text>
              ),
            )}
          </Text>
        </View>
      </View>
      {error ? (
        <View style={{ paddingStart: MIN_TOUCH_TARGET + space[1] }}>
          <FieldError ref={errorRef} message={error} />
        </View>
      ) : null}
    </View>
  );
}
