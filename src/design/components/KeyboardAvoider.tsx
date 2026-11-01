import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  keyboardOffsetFromWindowTop,
  sheetBottomPadding,
} from '../../lib/keyboard-layout';

// =============================================================================
// KeyboardAvoider — one keyboard strategy for both platforms.
// -----------------------------------------------------------------------------
// React Native 0.86 runs Android edge-to-edge unconditionally, and under
// edge-to-edge the window is NOT resized for the soft keyboard any more
// (adjustResize stops having a visible effect — the IME arrives as an inset
// instead). So Android needs the same `behavior="padding"` iOS always used;
// the old `behavior={undefined}` / `'height'` left composers and sheet CTAs
// under the keys. react-native-keyboard-controller would be the other answer,
// but it is a native module and would break Expo Go testing.
//
// KeyboardAvoidingView measures its frame relative to its PARENT but the
// keyboard relative to the SCREEN; the gap between the two is what
// `keyboardVerticalOffset` is for. Rather than a magic number, the outer
// View measures its own window position and feeds that in, so the same
// component is correct under a custom header, inside a SafeAreaView, or
// inside a full-screen Modal.
//
// Usage:
//   screen   <KeyboardAvoider>{list}{composer}</KeyboardAvoider>
//   sheet    <KeyboardAvoider style={{ justifyContent: 'flex-end' }}>
//              <Sheet style={{ paddingBottom: useSheetBottomPadding() }} />
//            </KeyboardAvoider>
// =============================================================================

interface KeyboardAvoiderProps {
  children: React.ReactNode;
  /** Style of the inner (padded) container — flex: 1 is always applied. */
  style?: StyleProp<ViewStyle>;
  /** Disable avoidance (e.g. while a nested modal owns the keyboard). */
  enabled?: boolean;
}

export function KeyboardAvoider({ children, style, enabled = true }: KeyboardAvoiderProps) {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [offset, setOffset] = useState(0);

  const measure = useCallback(() => {
    ref.current?.measureInWindow((_x, y) => {
      const next = keyboardOffsetFromWindowTop(y);
      setOffset((prev) => (prev === next ? prev : next));
    });
  }, []);

  return (
    // box-none on both layers: inside a sheet Modal the avoider covers the
    // whole screen, and the scrim BEHIND it must still receive taps.
    <View
      ref={ref}
      style={{ flex: 1 }}
      onLayout={measure}
      collapsable={false}
      pointerEvents="box-none"
    >
      <KeyboardAvoidingView
        pointerEvents="box-none"
        behavior="padding"
        enabled={enabled}
        keyboardVerticalOffset={offset}
        style={[{ flex: 1 }, style]}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}

/**
 * True while the soft keyboard is on screen. iOS gets the `will` events so
 * chrome collapses in step with the keyboard animation; Android only emits
 * `did` events.
 */
export function useKeyboardVisible(): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, () => setVisible(true));
    const hide = Keyboard.addListener(hideEvent, () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

/**
 * Bottom padding for a bottom sheet's footer: the safe-area inset while the
 * keyboard is closed, a small fixed gap while it is open (the keyboard
 * already covers the inset — padding by it again is the "double gap").
 *
 * Inside an RN Modal this reads the insets of the app-root SafeAreaProvider
 * through React context, which is correct because every sheet Modal here is
 * full-screen (`transparent`, edge-to-edge) — the window it measures is the
 * same window the modal draws over.
 */
export function useSheetBottomPadding(): number {
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  return sheetBottomPadding(insets.bottom, keyboardVisible);
}
