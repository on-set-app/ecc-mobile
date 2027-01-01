import { View } from 'react-native';

import { badgeText } from '../../lib/badges';
import { useTheme } from '../theme';
import { radius, space } from '../tokens';
import { Text } from './Text';

// =============================================================================
// CountBadge — the gold unread pill (DESIGN.md noise budget: unread is gold,
// `unread` with `unreadInk`; never red): an inbox row's unread messages, and
// the count on an in-page entry that leads to something new (the invitations
// row on Today, a project card's new applicants). Caption digits, tabular
// and Latin; nothing for 0, "99+" above 99. Solid (it is read, not tapped),
// the same in light and dark, and it never moves. Hidden from the screen
// reader: the row or button it sits on says the count in its own label.
// =============================================================================

const BADGE_SIZE = 20;

export function CountBadge({ count, testID }: { count: number | null | undefined; testID?: string }) {
  const theme = useTheme();
  const text = badgeText(count);
  if (text === null) return null;
  return (
    <View
      testID={testID}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        minWidth: BADGE_SIZE,
        height: BADGE_SIZE,
        paddingHorizontal: space[1],
        borderRadius: radius.pill,
        backgroundColor: theme.unread,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Text variant="caption" compact tabular style={{ color: theme.unreadInk }}>
        {text}
      </Text>
    </View>
  );
}
