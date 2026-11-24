import { useTranslation } from 'react-i18next';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { mirrorForDirection } from '../../i18n/direction';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { MIN_TOUCH_TARGET } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// BackLink — the iOS back affordance (chevron + "Back") for the few screens
// that cannot use the native stack header (full-bleed camera, wizards).
// Every other pushed screen uses the native header's back button.
// -----------------------------------------------------------------------------
// The visible label is ~24×17, so the hit area is the Pressable's own box
// (min 44×44), not `hitSlop`: react-native-web ignores hitSlop, which left
// the web target at the label's size.
// =============================================================================

export interface BackLinkProps {
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

export function BackLink({ onPress, style }: BackLinkProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  // The chevron points toward the leading edge: left in LTR, right in RTL.
  const mirror = mirrorForDirection(useLayoutDirection());
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      style={[
        {
          minHeight: MIN_TOUCH_TARGET,
          minWidth: MIN_TOUCH_TARGET,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 2,
          marginStart: -6,
        },
        style,
      ]}
    >
      <Svg width={20} height={24} viewBox="0 0 20 24" style={mirror}>
        <Path d="M12.5 4.5 5 12l7.5 7.5" stroke={theme.text.primary} strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      <Text variant="callout" weight="400" tone="primary" numberOfLines={1} style={{ fontSize: 17 }}>
        {t('common.back')}
      </Text>
    </Pressable>
  );
}
