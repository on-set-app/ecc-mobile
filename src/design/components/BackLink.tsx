import { useTranslation } from 'react-i18next';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';

import { MIN_TOUCH_TARGET } from '../tokens';
import { Text } from './Text';

// =============================================================================
// BackLink — the one back affordance: a plain "Back" text link.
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
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      style={[
        {
          minHeight: MIN_TOUCH_TARGET,
          minWidth: MIN_TOUCH_TARGET,
          justifyContent: 'center',
          alignItems: 'flex-start',
        },
        style,
      ]}
    >
      <Text variant="label" tone="secondary" numberOfLines={1}>
        {t('common.back')}
      </Text>
    </Pressable>
  );
}
