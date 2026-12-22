import { Pressable, View } from 'react-native';

import { Text, TickMark, useTickMotion } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, space } from '@/src/design/tokens';
import { consentSentence, consentSentenceParts } from '@/src/lib/consent-sentence';

// =============================================================================
// ConsentCheckbox — the sign-up consent (B1, Create account): "I agree to
// the Terms and the Privacy Policy." with both documents tappable.
// -----------------------------------------------------------------------------
// The box is its own 44 pt control, named with the whole sentence; tapping
// the sentence ticks it too. The two links are separate controls, so a
// screen reader reaches box, Terms and Privacy one by one. Same box as
// ChecklistField and TickBox (TickMark): ink fill with a canvas tick, control
// outline when empty. The box springs once when a press ticks it, while
// motion is allowed (docs/design/motion-guideline.md). A plain one-sentence
// tick ("I am 18 or older.") is the shared TickBox row.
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
  /** "I agree to the" (spaces are added: src/lib/consent-sentence.ts) */
  lead: string;
  termsLabel: string;
  /** "and" */
  joiner: string;
  privacyLabel: string;
  /** "." */
  tail: string;
  onOpenTerms: () => void;
  onOpenPrivacy: () => void;
}

export function ConsentCheckbox({
  checked,
  onToggle,
  lead,
  termsLabel,
  joiner,
  privacyLabel,
  tail,
  onOpenTerms,
  onOpenPrivacy,
}: ConsentProps) {
  const theme = useTheme();
  const copy = { lead, terms: termsLabel, joiner, privacy: privacyLabel, tail };
  const sentence = consentSentence(copy);
  const parts = consentSentenceParts(copy);
  const linkStyle = { color: theme.text.primary } as const;
  const selectMotion = useTickMotion(checked);
  const toggle = () => {
    selectMotion.arm();
    onToggle();
  };

  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[1] }}>
      <Pressable
        onPress={toggle}
        accessibilityRole="checkbox"
        accessibilityLabel={sentence}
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
          {parts.lead}
          <Text variant="subhead" weight="600" style={linkStyle} onPress={onOpenTerms} accessibilityRole="link">
            {termsLabel}
          </Text>
          {parts.joiner}
          <Text variant="subhead" weight="600" style={linkStyle} onPress={onOpenPrivacy} accessibilityRole="link">
            {privacyLabel}
          </Text>
          {parts.tail}
        </Text>
      </View>
    </View>
  );
}
