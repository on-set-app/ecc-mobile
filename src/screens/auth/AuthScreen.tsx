import type { ReactNode, RefObject } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';

import { KeyboardAvoider, ScreenHeader, ScreenShell } from '@/src/design/components';
import { space } from '@/src/design/tokens';

// =============================================================================
// The frame every sign-in and sign-up screen shares (B1): the ON-SET canvas
// with its enter animation (ScreenShell), the header drawn in the page
// (ScreenHeader: round Back and the compact title on a pushed screen; the
// large title on a signed-in step, with Sign out trailing), the form in a
// scroll view that keeps taps while the keyboard is up, and the screen's one
// primary action pinned under it, above the keyboard.
// =============================================================================

interface Props {
  title: string;
  /** Back (a pushed signed-out screen). Omit on a signed-in step. */
  onBack?: () => void;
  /** Trailing header controls (Sign out on a signed-in step). */
  actions?: ReactNode;
  /** The scroll view a form lives in, for useFormErrors. */
  scrollRef?: RefObject<ScrollViewInstance | null>;
  /** Pinned under the form: the primary action and what belongs with it. */
  footer?: ReactNode;
  children: ReactNode;
}

export function AuthScreen({ title, onBack, actions, scrollRef, footer, children }: Props) {
  return (
    <ScreenShell>
      <View style={{ paddingHorizontal: space[4] }}>
        <ScreenHeader title={title} onBack={onBack} actions={actions} />
      </View>
      <KeyboardAvoider>
        <ScrollView
          ref={scrollRef}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[3],
            paddingBottom: space[6],
            gap: space[6],
          }}
        >
          {children}
        </ScrollView>
        {footer ? (
          <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4], gap: space[2] }}>
            {footer}
          </View>
        ) : null}
      </KeyboardAvoider>
    </ScreenShell>
  );
}
