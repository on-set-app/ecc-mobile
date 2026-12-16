import { useEffect, useState, type ReactNode } from 'react';
import { useIsFocused } from 'expo-router';
import { type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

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

  useEffect(() => {
    reportHeight(focused && height > 0 ? height : null);
    return () => reportHeight(null);
  }, [focused, height, reportHeight]);

  return (
    <SafeAreaView
      edges={['bottom']}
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
