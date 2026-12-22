import { View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

/** A hairline, "or", a hairline (Sign in, Create account): the rules are decorative, the word is read. */
export function OrDivider({ label }: { label: string }) {
  const theme = useTheme();
  const rule = { flex: 1, height: 1, backgroundColor: theme.border } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
      <View style={rule} importantForAccessibility="no" accessibilityElementsHidden />
      <Text variant="footnote" tone="secondary">
        {label}
      </Text>
      <View style={rule} importantForAccessibility="no" accessibilityElementsHidden />
    </View>
  );
}
