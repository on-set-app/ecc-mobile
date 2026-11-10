import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useTheme } from '../theme';

// =============================================================================
// VerifiedMark — the green check that sits next to a verified name.
// -----------------------------------------------------------------------------
// DESIGN.md: "Verification is a check next to the name", never a tag or a
// pill. Green means "checked by ON-SET", so it renders only for a verified
// identity (talent ID) or a verified company. The word is in the a11y label,
// so the state is never carried by colour alone.
// =============================================================================

interface Props {
  readonly size?: number;
  /** Spoken label; defaults to "Verified". */
  readonly label?: string;
}

export function VerifiedMark({ size = 20, label }: Props) {
  const theme = useTheme();
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ?? t('profile.verified')}
    >
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M12 2.5l2.3 1.7 2.8-.1.9 2.7 2.3 1.6-.9 2.7.9 2.7-2.3 1.6-.9 2.7-2.8-.1L12 21.5l-2.3-1.7-2.8.1-.9-2.7-2.3-1.6.9-2.7-.9-2.7 2.3-1.6.9-2.7 2.8.1z"
          fill={theme.verified}
        />
        <Path
          d="M8.2 12.2l2.6 2.6 5-5.4"
          stroke={theme.surface}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </View>
  );
}
