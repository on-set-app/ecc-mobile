import { View } from 'react-native';

import { Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';

// -----------------------------------------------------------------------------
// Wordmark — "ON-SET", always LTR, the hyphen drawn as an amber bar (a fill,
// never amber text). Leads the email-entry screen (it led /welcome before).
// -----------------------------------------------------------------------------
export function Wordmark() {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel="ON-SET"
      style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: 3 }}
    >
      <Text variant="title3" weight="700" style={{ letterSpacing: 1.5, writingDirection: 'ltr' }}>
        ON
      </Text>
      <View style={{ width: 9, height: 3, borderRadius: 1, backgroundColor: theme.accent }} />
      <Text variant="title3" weight="700" style={{ letterSpacing: 1.5, writingDirection: 'ltr' }}>
        SET
      </Text>
    </View>
  );
}
