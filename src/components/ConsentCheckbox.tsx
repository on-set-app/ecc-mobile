import { Pressable, View } from 'react-native';

import { AnimatedIcon, Text, useSelectIconTrigger } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';

import { CheckGlyph } from './AccountTypeCard';

// =============================================================================
// ConsentCheckbox — "I agree to the Terms of Service and the Privacy
// Policy." with both documents tappable (round 4 set 2: consent is a tick on
// the account-type screen, and Continue waits for it).
// -----------------------------------------------------------------------------
// The box is its own 44 pt control, named with the whole sentence; tapping
// the sentence ticks it too. The two links are separate controls, so a
// screen reader reaches box, Terms and Privacy one by one. Same box as
// ChecklistField: ink fill with a canvas tick, control outline when empty.
// The box springs once when a press ticks it (docs/design/motion-guideline.md).
// =============================================================================

const BOX_SIZE = 22;

interface Props {
  checked: boolean;
  onToggle: () => void;
  /** "I agree to the " */
  lead: string;
  termsLabel: string;
  /** " and the " */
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
}: Props) {
  const theme = useTheme();
  const sentence = `${lead}${termsLabel}${joiner}${privacyLabel}${tail}`;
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
        style={{
          width: MIN_TOUCH_TARGET,
          minHeight: MIN_TOUCH_TARGET,
          alignItems: 'flex-start',
          justifyContent: 'center',
        }}
      >
        <AnimatedIcon
          trigger={selectMotion.trigger}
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
      </Pressable>
      <View style={{ flex: 1, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' }}>
        {/* Links are ink semibold, never underlined, never amber text. */}
        <Text variant="subhead" tone="secondary" onPress={toggle}>
          {lead}
          <Text
            variant="subhead"
            weight="600"
            style={linkStyle}
            onPress={onOpenTerms}
            accessibilityRole="link"
          >
            {termsLabel}
          </Text>
          {joiner}
          <Text
            variant="subhead"
            weight="600"
            style={linkStyle}
            onPress={onOpenPrivacy}
            accessibilityRole="link"
          >
            {privacyLabel}
          </Text>
          {tail}
        </Text>
      </View>
    </View>
  );
}
