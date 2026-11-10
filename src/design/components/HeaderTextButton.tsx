import { Platform, Pressable } from 'react-native';

import { MIN_TOUCH_TARGET, space } from '../tokens';
import { Text } from './Text';

// A navigation-bar text action (Cancel, Done, Save, Edit). Plain text, never
// underlined: the confirming verb is semibold, Cancel is regular (HIG).
// Tint is ink; a disabled verb is tertiary.
interface Props {
  label: string;
  onPress: () => void;
  /** The confirming verb of a form sheet (Save, Send, Done). */
  emphasized?: boolean;
  disabled?: boolean;
  tone?: 'primary' | 'danger';
}

export function HeaderTextButton({ label, onPress, emphasized = false, disabled = false, tone = 'primary' }: Props) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      hitSlop={8}
      style={{
        minHeight: MIN_TOUCH_TARGET,
        minWidth: MIN_TOUCH_TARGET,
        justifyContent: 'center',
        paddingHorizontal: 4,
        // Native bars inset their items by the layout margin; the web JS
        // header does not, which left text actions 4 pt from the edge.
        marginHorizontal: Platform.OS === 'web' ? space[3] : 0,
      }}
    >
      <Text
        variant="headline"
        weight={emphasized ? '600' : '400'}
        tone={disabled ? 'tertiary' : tone}
        compact
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}
