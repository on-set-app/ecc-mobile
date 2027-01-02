import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  Keyboard,
  Platform,
  ScrollView,
  TextInput,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  KeyboardAvoidingView,
  useKeyboardHandler,
  useReanimatedFocusedInput,
} from 'react-native-keyboard-controller';
import { runOnJS, useAnimatedReaction } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  FIELD_REVEAL_MARGIN,
  FIELD_REVEAL_SETTLE_MS,
  floatingSheetBottomPadding,
  revealScrollOffset,
} from '../../lib/keyboard-layout';
import { useClearNavBarHeight } from './nav-bar-inset';

// =============================================================================
// The keyboard rule (DESIGN.md, Keyboard): one behaviour on both platforms.
// -----------------------------------------------------------------------------
// Every screen and sheet with a text field is built from these two parts:
//
//   <KeyboardAvoider>                          the area above the keyboard
//     <KeyboardScrollView>…fields…</KeyboardScrollView>
//     <BottomBar>…main button…</BottomBar>     optional, the LAST child
//   </KeyboardAvoider>
//
// 1. KeyboardAvoider shrinks to the space above the keyboard, in step with
//    the keyboard animation. It is react-native-keyboard-controller's
//    KeyboardAvoidingView (`padding`, `automaticOffset`): it measures its own
//    place in the window natively, so it is right under a header, inside a
//    SafeAreaView and inside a full-screen sheet Modal, and it keeps working
//    under Android edge-to-edge, where the window is no longer resized for
//    the keyboard. (React Native's own KeyboardAvoidingView needed a
//    hand-tuned offset and did nothing on Android without a `behavior`:
//    the "sometimes lifted, sometimes not" button.)
// 2. Whatever is pinned under the scroll view (a BottomBar, an AuthScreen
//    footer, a sheet's footer, the chat composer) therefore rides on the
//    keyboard. Buttons inside the scroll view scroll with the content.
// 3. KeyboardScrollView brings the focused field into view, FIELD_REVEAL_MARGIN
//    clear of the keyboard or of the bar riding on it, when the keyboard
//    opens, when focus moves, when the visible area shrinks and when a
//    multiline field grows. The content stays scrollable while the keyboard
//    is open, and taps on buttons land on the first touch.
//
// Nothing else imports React Native's KeyboardAvoidingView: the guard test
// (src/design/keyboard-usage.test.ts) fails if a file does.
// =============================================================================

interface KeyboardAvoiderProps {
  children: React.ReactNode;
  /** Style of the (padded) container — flex: 1 is always applied. */
  style?: StyleProp<ViewStyle>;
  /** Disable avoidance (e.g. while a nested modal owns the keyboard). */
  enabled?: boolean;
}

export function KeyboardAvoider({ children, style, enabled = true }: KeyboardAvoiderProps) {
  return (
    // box-none: inside a sheet Modal the avoider covers the whole screen, and
    // the scrim BEHIND it must still receive taps.
    <KeyboardAvoidingView
      pointerEvents="box-none"
      behavior="padding"
      automaticOffset
      enabled={enabled}
      style={[{ flex: 1 }, style]}
    >
      {children}
    </KeyboardAvoidingView>
  );
}

export interface KeyboardScrollViewProps extends ScrollViewProps {
  /** Room kept between the focused field and the keyboard (or the bar on it). */
  revealMargin?: number;
}

/**
 * The scroll view of every form, on a screen or in a sheet: a ScrollView that
 * keeps taps while the keyboard is up and scrolls the focused field into
 * view. Put it inside a KeyboardAvoider.
 */
export const KeyboardScrollView = forwardRef<ScrollViewInstance, KeyboardScrollViewProps>(
  function KeyboardScrollView(
    {
      revealMargin = FIELD_REVEAL_MARGIN,
      onLayout,
      onScroll,
      onContentSizeChange,
      scrollEventThrottle = 16,
      keyboardShouldPersistTaps = 'handled',
      children,
      ...rest
    },
    ref,
  ) {
    const scrollRef = useRef<ScrollViewInstance>(null);
    useImperativeHandle(ref, () => scrollRef.current as ScrollViewInstance, []);
    const scrollY = useRef(0);
    const viewportHeight = useRef(0);
    const contentHeight = useRef(0);
    // Under a clear navigation bar (iOS 26+) the scroll view runs beneath the
    // bar and UIKit insets its content by it: the bar hides the viewport's top.
    const clearBarHeight = useClearNavBarHeight();
    const topInset = rest.contentInsetAdjustmentBehavior === 'automatic' ? clearBarHeight : 0;
    const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const reveal = useCallback(() => {
      const scroll = scrollRef.current;
      const content = scroll?.getInnerViewRef();
      // React Native Web has no currentlyFocusedInput: there the browser
      // scrolls a focused field into view itself.
      const focused = (TextInput.State as Partial<typeof TextInput.State>).currentlyFocusedInput;
      const input = typeof focused === 'function' ? focused() : null;
      if (!scroll || !content || !input || viewportHeight.current <= 0) return;
      // Measured in the scroll content's own coordinates, so the answer does
      // not depend on where the scroll view sits on screen. A field outside
      // this scroll view (a search field in a sheet's header) does not
      // measure against it and is left alone.
      input.measureLayout(
        content,
        (_x, y, _width, height) => {
          // Belt and braces: a field on another screen of the stack is not
          // inside this content.
          if (y < 0 || y > contentHeight.current) return;
          const next = revealScrollOffset({
            fieldTop: y,
            fieldHeight: height,
            scrollY: scrollY.current,
            viewportHeight: viewportHeight.current,
            margin: revealMargin,
            topInset,
          });
          if (next !== null) scroll.scrollTo({ y: next, animated: true });
        },
        () => {},
      );
    }, [revealMargin, topInset]);

    // Reveal once the visible area holds still: the avoider resizes the
    // scroll view frame by frame while the keyboard moves.
    const revealSoon = useCallback(() => {
      if (settleTimer.current) clearTimeout(settleTimer.current);
      settleTimer.current = setTimeout(reveal, FIELD_REVEAL_SETTLE_MS);
    }, [reveal]);
    useEffect(
      () => () => {
        if (settleTimer.current) clearTimeout(settleTimer.current);
      },
      [],
    );

    // The keyboard finished opening or changed size.
    useKeyboardHandler(
      {
        onEnd: (event) => {
          'worklet';
          if (event.height > 0) runOnJS(revealSoon)();
        },
      },
      [revealSoon],
    );
    // Focus moved to another field (the keyboard may not move at all).
    const { input } = useReanimatedFocusedInput();
    useAnimatedReaction(
      () => input.value?.target ?? -1,
      (current, previous) => {
        if (current !== -1 && current !== previous) runOnJS(revealSoon)();
      },
      [revealSoon],
    );

    return (
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps={keyboardShouldPersistTaps}
        scrollEventThrottle={scrollEventThrottle}
        {...rest}
        onLayout={(event: LayoutChangeEvent) => {
          const next = event.nativeEvent.layout.height;
          const shrank = next < viewportHeight.current;
          viewportHeight.current = next;
          if (shrank) revealSoon();
          onLayout?.(event);
        }}
        onScroll={(event: NativeSyntheticEvent<NativeScrollEvent>) => {
          scrollY.current = event.nativeEvent.contentOffset.y;
          onScroll?.(event);
        }}
        onContentSizeChange={(width: number, height: number) => {
          contentHeight.current = height;
          // A multiline field grew under the caret.
          revealSoon();
          onContentSizeChange?.(width, height);
        }}
      >
        {children}
      </ScrollView>
    );
  },
);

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
 * Bottom padding inside a floating sheet (SheetPanel), under its footer or
 * its last row: what is left of the safe-area inset once the sheet stands
 * off the bottom edge while the keyboard is closed, a small fixed gap while
 * it is open (the sheet then floats above the keys — padding by the inset
 * again is the "double gap").
 *
 * Inside an RN Modal this reads the insets of the app-root SafeAreaProvider
 * through React context, which is correct because every sheet Modal here is
 * full-screen (`transparent`, edge-to-edge) — the window it measures is the
 * same window the modal draws over.
 */
export function useSheetBottomPadding(): number {
  const insets = useSafeAreaInsets();
  const keyboardVisible = useKeyboardVisible();
  return floatingSheetBottomPadding(insets.bottom, keyboardVisible);
}
