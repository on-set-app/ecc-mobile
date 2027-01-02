import type { ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  View,
  type ScrollViewInstance,
  type ScrollViewProps,
} from 'react-native';

import {
  Button,
  KeyboardAvoider,
  KeyboardScrollView,
  ScreenHeader,
  ScreenShell,
  Stack,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { space } from '@/src/design/tokens';

// The bottom inset belongs to the BottomBar, which pads it itself.
const EDGES_ABOVE_BOTTOM_BAR = ['top', 'left', 'right'] as const;

// =============================================================================
// SettingsPage — the frame of Settings and the pages one step in from it
// (notifications, privacy, support, report, sign out, verification): the
// canvas with the screen enter (ScreenShell), the header drawn in the page
// (round Back leading, the compact title, optional round buttons trailing;
// DESIGN.md, Navigation rules), then the page's scrolling body with the
// 16 margin and 24 between groups, kept above the keyboard for the pages
// with a form (support, report). A form's Submit goes in `bottomBar` (a
// BottomBar), pinned under the scrolling body: it rides on the keyboard, so
// the keyboard never covers it, with the form's one message beside it.
//
// These pages hide the native bar (the root stack's default), so Back reads
// first for screen readers and the edge swipe still pops the stack.
//
// `backdrop` draws something behind the page over the canvas colour (unused
// today: Sign out stands on the still canvas).
// =============================================================================

export interface SettingsPageProps {
  title: string;
  onBack: () => void;
  /** Round buttons at the header's trailing end. */
  actions?: ReactNode;
  /** Pull to refresh, a keyboard dismiss mode and the like. */
  scrollProps?: Omit<ScrollViewProps, 'contentContainerStyle' | 'children'>;
  /** The scrolling body, for a form that brings its first error into view (useFormErrors). */
  scrollRef?: Ref<ScrollViewInstance>;
  /** Replaces the scrolling body (a loading or error state). */
  state?: ReactNode;
  /** Drawn behind the whole page, over the canvas. */
  backdrop?: ReactNode;
  /** A BottomBar under the scrolling body (a form's Submit): it rides on the keyboard. */
  bottomBar?: ReactNode;
  children?: ReactNode;
}

export function SettingsPage({
  title,
  onBack,
  actions,
  scrollProps,
  scrollRef,
  state,
  backdrop,
  bottomBar,
  children,
}: SettingsPageProps) {
  const theme = useTheme();
  // On a tab screen the scrolling body runs beneath the tab bar's glass; a
  // state that does not scroll stays above it. Off the tabs (every page
  // using this today) the bar covers nothing and this changes nothing.
  const tabBar = useTabBarInset();
  const page = (
    <ScreenShell
      underTabBar={!state}
      edges={bottomBar && !state ? EDGES_ABOVE_BOTTOM_BAR : undefined}
      style={backdrop ? { backgroundColor: 'transparent' } : undefined}
    >
      <ScreenHeader
        title={title}
        onBack={onBack}
        actions={actions}
        style={{ paddingHorizontal: space[4], paddingTop: space[2] }}
      />
      {state ?? (
        <KeyboardAvoider>
          <KeyboardScrollView
            ref={scrollRef}
            scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
            {...scrollProps}
            contentContainerStyle={{
              paddingHorizontal: space[4],
              paddingTop: space[3],
              paddingBottom: (bottomBar ? space[4] : space[16]) + tabBar.overlap,
              gap: space[6],
            }}
          >
            {children}
          </KeyboardScrollView>
          {bottomBar}
        </KeyboardAvoider>
      )}
    </ScreenShell>
  );
  if (!backdrop) return page;
  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {backdrop}
      {page}
    </View>
  );
}

/** The body while a page loads (no message) or when its read failed. */
export function SettingsPageState({
  title,
  message,
  retryLabel,
  onRetry,
}: {
  /** A headline saying what failed, above the message. */
  title?: string;
  /** Null while loading. */
  message: string | null;
  retryLabel?: string;
  onRetry?: () => void;
}) {
  const theme = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6] }}>
      {message === null ? (
        <ActivityIndicator color={theme.text.secondary} />
      ) : (
        <Stack gap={3} style={{ alignItems: 'center' }}>
          {title ? (
            <Text variant="headline" align="center" accessibilityRole="header">
              {title}
            </Text>
          ) : null}
          {/* The fallback copy can be the headline itself: say it once. */}
          {message !== title ? (
            <Text variant="callout" tone="secondary" align="center">
              {message}
            </Text>
          ) : null}
          {onRetry && retryLabel ? (
            <Button label={retryLabel} variant="secondary" size="md" onPress={onRetry} />
          ) : null}
        </Stack>
      )}
    </View>
  );
}
