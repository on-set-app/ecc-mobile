import { ActivityIndicator, Platform, Pressable, StyleSheet, View } from 'react-native';

import { sheetActionLook, sheetInkColor } from '../sheet-action';
import { useTheme } from '../theme';
import { MIN_TOUCH_TARGET, space } from '../tokens';
import { Text } from './Text';

// A navigation-bar text action (Cancel, Done, Save, Edit). Plain text, never
// underlined: the confirming verb is semibold, Cancel is regular (HIG).
// Tint is ink; a disabled verb is tertiary.
//
// Not for a sheet's bar (DESIGN.md, Sheets): there Cancel or Back is the
// round close or back button (SheetCloseButton) and the verb is the round
// gold check (SheetConfirmButton); an action that sends or ends something
// is a full-width button at the sheet's foot.

interface Props {
  label: string;
  onPress: () => void;
  /** The confirming verb of a pushed screen's bar (Save, Done). */
  emphasized?: boolean;
  disabled?: boolean;
  /** Request in flight: a spinner in place of the label, same size. */
  busy?: boolean;
  tone?: 'primary' | 'danger';
  /** What happens, or why it is disabled ("Tick the agreement to continue"). */
  accessibilityHint?: string;
}

export function HeaderTextButton({
  label,
  onPress,
  emphasized = false,
  disabled = false,
  busy = false,
  tone = 'primary',
  accessibilityHint,
}: Props) {
  const theme = useTheme();
  const look = sheetActionLook({ prominent: false, tone, disabled, busy });
  const ink = sheetInkColor(look.ink, theme.scheme);
  return (
    <Pressable
      onPress={onPress}
      disabled={!look.pressable}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !look.pressable, busy }}
      hitSlop={8}
      style={{
        minHeight: MIN_TOUCH_TARGET,
        minWidth: MIN_TOUCH_TARGET,
        justifyContent: 'center',
        paddingHorizontal: space[1],
        // Native bars inset their items by the layout margin; the web JS
        // header does not, which left text actions 4 pt from the edge.
        marginHorizontal: Platform.OS === 'web' ? space[3] : 0,
      }}
    >
      <View style={{ justifyContent: 'center' }}>
        {/* The label stays laid out while busy so the button keeps its width. */}
        <Text
          variant="headline"
          weight={emphasized ? '600' : '400'}
          compact
          numberOfLines={1}
          style={{ color: ink, opacity: look.spinner ? 0 : 1 }}
        >
          {label}
        </Text>
        {look.spinner ? (
          <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
            <ActivityIndicator size="small" color={ink} />
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}
