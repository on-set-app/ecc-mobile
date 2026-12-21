import { Pressable, View } from 'react-native';

import { AnimatedIcon, Text, useSelectIconTrigger } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { consentSentence, consentSentenceParts } from '@/src/lib/consent-sentence';

import { CheckGlyph } from './AccountTypeCard';

// =============================================================================
// The sign-up ticks (B1, Create account).
//   * ConsentCheckbox — "I agree to the Terms and the Privacy Policy." with
//     both documents tappable. The box is its own 44 pt control, named with
//     the whole sentence; tapping the sentence ticks it too. The two links
//     are separate controls, so a screen reader reaches box, Terms and
//     Privacy one by one.
//   * CheckboxRow — one sentence and its box ("I am 18 or older."), the
//     whole row one 44 pt control.
// Same box as ChecklistField: ink fill with a canvas tick, control outline
// when empty. It springs once when a press ticks it
// (docs/design/motion-guideline.md).
// =============================================================================

const BOX_SIZE = 22;

function TickBox({ checked, trigger }: { checked: boolean; trigger: number }) {
  const theme = useTheme();
  return (
    <AnimatedIcon
      trigger={trigger}
      style={{
        width: BOX_SIZE,
        height: BOX_SIZE,
        borderRadius: radius.xs,
        borderWidth: checked ? 0 : 1.5,
        borderColor: theme.borderControl,
        backgroundColor: checked ? theme.text.primary : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {checked ? <CheckGlyph color={theme.bg} size={14} /> : null}
    </AnimatedIcon>
  );
}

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
  const selectMotion = useSelectIconTrigger(checked);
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
        <TickBox checked={checked} trigger={selectMotion.trigger} />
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

export function CheckboxRow({ checked, onToggle, label }: { checked: boolean; onToggle: () => void; label: string }) {
  const selectMotion = useSelectIconTrigger(checked);
  return (
    <Pressable
      onPress={() => {
        selectMotion.arm();
        onToggle();
      }}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked }}
      aria-checked={checked}
      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space[1], minHeight: MIN_TOUCH_TARGET }}
    >
      <View style={BOX_CELL}>
        <TickBox checked={checked} trigger={selectMotion.trigger} />
      </View>
      <View style={{ flex: 1, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}>
        <Text variant="subhead" tone="secondary">
          {label}
        </Text>
      </View>
    </Pressable>
  );
}
