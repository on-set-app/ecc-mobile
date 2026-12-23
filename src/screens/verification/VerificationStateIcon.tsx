import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useState } from 'react';
import { View } from 'react-native';

import { QuietFadeIn } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import {
  successFadePlays,
  verificationStateMeta,
  verificationSuccessTrigger,
} from '@/src/design/verification-state';
import type { VerificationSummaryState } from '@/src/lib/verification-checks';

const ICON_SIZE = 24;

/**
 * The shape that goes with a verification state's words. Decorative: the
 * words sit right beside it and are what a screen reader hears.
 *
 * `playOnSuccess` (the verification status page) makes it a success moment
 * (docs/design/motion-guideline.md): the new icon fades in once, quietly
 * (QuietFadeIn), when the state changes INTO in review (the person just
 * submitted) or approved while the page is open, never on mount or for a
 * rejection. Off where the state may still be loading in after mount (the Me
 * tab row), which would read as a change.
 */
export function VerificationStateIcon({
  state,
  playOnSuccess = false,
}: {
  state: VerificationSummaryState;
  playOnSuccess?: boolean;
}) {
  const theme = useTheme();
  const trigger = playOnSuccess ? verificationSuccessTrigger(state) : null;
  // Counts the changes into a success; each one remounts the fade, so it
  // plays once per change. Derived during render, like AnimatedIcon.
  const [seen, setSeen] = useState({ trigger, plays: 0 });
  if (seen.trigger !== trigger) {
    setSeen({ trigger, plays: successFadePlays(seen.trigger, trigger) ? seen.plays + 1 : seen.plays });
  }
  const { icon, tone } = verificationStateMeta(state);
  const color =
    tone === 'success' ? theme.verified : tone === 'danger' ? theme.danger : theme.text.secondary;
  return (
    <View
      accessible={false}
      aria-hidden
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <QuietFadeIn key={seen.plays} play={seen.plays > 0}>
        <MaterialIcons name={icon} size={ICON_SIZE} color={color} />
      </QuietFadeIn>
    </View>
  );
}
