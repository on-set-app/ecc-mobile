import { Switch, View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { size, space } from '@/src/design/tokens';

// =============================================================================
// A switch row for the P-10 "What producers see" group: title, one line on
// what it does, the platform switch. Not a ListRow: its accessible wrapper
// would hide the switch from VoiceOver, so the switch itself carries the
// label and the hint.
// =============================================================================

interface PrivacySwitchRowProps {
  title: string;
  hint: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (next: boolean) => void;
}

export function PrivacySwitchRow({ title, hint, value, disabled = false, onValueChange }: PrivacySwitchRowProps) {
  const theme = useTheme();
  return (
    <View
      style={{
        minHeight: size.row,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        paddingHorizontal: space[4],
        paddingVertical: space[3],
      }}
    >
      <View style={{ flex: 1, gap: 2 }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        <Text variant="rowTitle">{title}</Text>
        <Text variant="subhead" tone="secondary">
          {hint}
        </Text>
      </View>
      <Switch
        value={value}
        disabled={disabled}
        onValueChange={onValueChange}
        trackColor={{ false: theme.chip, true: theme.text.primary }}
        thumbColor={theme.surface}
        ios_backgroundColor={theme.chip}
        accessibilityLabel={title}
        accessibilityHint={hint}
      />
    </View>
  );
}
