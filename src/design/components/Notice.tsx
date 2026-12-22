import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { radius, space } from '../tokens';
import { useTheme } from '../theme';
import { Text } from './Text';

// =============================================================================
// Notice — the design's amber note (DESIGN.md, Shared parts): a soft amber
// box, radius 16, 12 pt ink in deep amber. It carries one closing sentence a
// screen wants read before acting ("Only shared after booking.", "Turn on
// notifications…"), never an error (errors are FieldError / FormMessage) and
// never a heading. At most one per screen, with at most one text action.
//
//   <Notice message={t('roles.detail.notice')} />
//   <Notice message={t('notifs.offTip')} action={{ label: t('common.turnOn'), onPress }} />
// =============================================================================

export interface NoticeAction {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
}

interface Props {
  message: string;
  action?: NoticeAction;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** The design's `.notice`: 16 corner, 12 padding. */
export const NOTICE_RADIUS = radius.md;

export function Notice({ message, action, style, testID }: Props) {
  const theme = useTheme();
  return (
    <View
      testID={testID}
      style={[
        {
          backgroundColor: theme.accentSoft,
          borderRadius: NOTICE_RADIUS,
          padding: space[3],
          gap: space[1],
        },
        style,
      ]}
    >
      <Text variant="footnote" tone="accent">
        {message}
      </Text>
      {action ? (
        <Pressable
          onPress={action.onPress}
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel ?? action.label}
          // The row is short; the slop gives it a full touch target.
          hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
          style={{ alignSelf: 'flex-start' }}
        >
          <Text variant="footnote" tone="accent" weight="600">
            {action.label}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
