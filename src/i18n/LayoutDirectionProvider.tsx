import { LocaleProvider } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { setNativeLayoutDirection } from '../../modules/layout-direction';

import { LAYOUT_DIRECTIONS } from './direction';
import { LayoutDirectionContext, useLocaleLayoutDirection } from './layout-direction-context';

// =============================================================================
// LayoutDirectionProvider — the one place the app's direction is applied.
// -----------------------------------------------------------------------------
//   1. A root view with a `direction` style: Yoga lays the whole tree out in
//      that direction and Fabric pushes it to every native view, so a
//      language switch re-lays the running app out without a reload.
//   2. expo-router's LocaleProvider: the navigators read it (useLocale), and
//      the native stack passes it to each screen's header config, which on
//      iOS sets the navigation controller's semanticContentAttribute (back
//      chevron side, swipe-back edge, push direction) and on Android the
//      toolbar's layoutDirection (react-native-screens).
//   3. LayoutDirectionContext for components (`useLayoutDirection()`).
//   4. On iOS, the UIKit layout-direction trait (modules/layout-direction),
//      re-applied whenever the direction changes. src/i18n/index.ts also sets
//      it before the first render; this keeps it right for any later change.
// Wrap the root navigator with it; nothing above it may depend on direction.
// =============================================================================

const styles = StyleSheet.create({
  rtl: { flex: 1, direction: LAYOUT_DIRECTIONS.RTL },
  ltr: { flex: 1, direction: LAYOUT_DIRECTIONS.LTR },
});

export function LayoutDirectionProvider({ children }: { children: ReactNode }) {
  const direction = useLocaleLayoutDirection();
  useEffect(() => {
    void setNativeLayoutDirection(direction);
  }, [direction]);
  return (
    <LayoutDirectionContext value={direction}>
      <LocaleProvider direction={direction}>
        <View style={direction === LAYOUT_DIRECTIONS.RTL ? styles.rtl : styles.ltr}>{children}</View>
      </LocaleProvider>
    </LayoutDirectionContext>
  );
}
