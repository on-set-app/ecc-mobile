import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { View } from 'react-native';

import { useTheme } from '@/src/design/theme';
import { verificationStateMeta } from '@/src/design/verification-state';
import type { VerificationSummaryState } from '@/src/lib/verification-checks';

const ICON_SIZE = 24;

/**
 * The shape that goes with a verification state's words. Decorative: the
 * words sit right beside it and are what a screen reader hears.
 */
export function VerificationStateIcon({ state }: { state: VerificationSummaryState }) {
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
      <MaterialIcons name={icon} size={ICON_SIZE} color={color} />
    </View>
  );
}
