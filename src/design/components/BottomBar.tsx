import { useEffect, useState, type ReactNode } from 'react';
import { useIsFocused } from 'expo-router';
import { Keyboard, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { space } from '../tokens';
import { useToastBottomBar } from './ToastProvider';

// =============================================================================
// BottomBar — the bar under a screen's content that holds its primary action
// (Save & continue, Submit). It pads for the home indicator and tells the
// toast host how tall it is while its screen is focused, so a toast always
// sits above the primary button instead of over it (round 4, F).
//
// Put a FormMessage inside it, above the button, for the one refusal that
// is tied to no field.
// =============================================================================

/**
 * Edges for a full-screen SafeAreaView whose content ends in a BottomBar.
 * The bar pads the bottom inset itself; a screen that pads it too doubles
 * it, because both read the same inset from the provider.
 */
export const SCREEN_EDGES_ABOVE_BOTTOM_BAR: readonly Edge[] = ['top', 'left', 'right'];

const BAR_EDGES: readonly Edge[] = ['bottom'];
const NO_EDGES: readonly Edge[] = [];

/** True while the software keyboard is up (iOS "will", Android "did"). */
function useKeyboardUp(): boolean {
  const [up, setUp] = useState(false);
  useEffect(() => {
    const show = () => setUp(true);
    const hide = () => setUp(false);
    const subs = [
      Keyboard.addListener('keyboardWillShow', show),
      Keyboard.addListener('keyboardWillHide', hide),
      Keyboard.addListener('keyboardDidShow', show),
      Keyboard.addListener('keyboardDidHide', hide),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);
  return up;
}

export function BottomBar({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reportHeight = useToastBottomBar();
  const focused = useIsFocused();
  const [height, setHeight] = useState(0);
  // With the keyboard up the bar rides on it, so the home-indicator inset
  // under the bar is dead space: drop it until the keyboard goes.
  const keyboardUp = useKeyboardUp();

  useEffect(() => {
    reportHeight(focused && height > 0 ? height : null);
    return () => reportHeight(null);
  }, [focused, height, reportHeight]);

  return (
    <SafeAreaView
      edges={keyboardUp ? NO_EDGES : BAR_EDGES}
      onLayout={(e) => setHeight(Math.round(e.nativeEvent.layout.height))}
      style={[
        { paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[3], gap: space[3] },
        style,
      ]}
    >
      {children}
    </SafeAreaView>
  );
}
