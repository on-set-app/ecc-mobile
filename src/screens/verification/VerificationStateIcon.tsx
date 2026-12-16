import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { View } from 'react-native';

import { AnimatedIcon } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { verificationStateMeta, verificationSuccessTrigger } from '@/src/design/verification-state';
import type { VerificationSummaryState } from '@/src/lib/verification-checks';

const ICON_SIZE = 24;

/**
 * The shape that goes with a verification state's words. Decorative: the
 * words sit right beside it and are what a screen reader hears.
 *
 * `playOnSuccess` (the verification status page) makes it a success moment
 * (docs/design/motion-guideline.md): one bounce when the state changes INTO
 * in review (the person just submitted) or approved while the page is open,
 * never on mount or for a rejection. Off where the state may still be
 * loading in after mount (the Me tab row), which would read as a change.
 */
export function VerificationStateIcon({
  state,
  playOnSuccess = false,
}: {
  state: VerificationSummaryState;
  playOnSuccess?: boolean;
}) {
  const theme = useTheme();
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
      <AnimatedIcon trigger={playOnSuccess ? verificationSuccessTrigger(state) : null}>
        <MaterialIcons name={icon} size={ICON_SIZE} color={color} />
      </AnimatedIcon>
    </View>
  );
}
