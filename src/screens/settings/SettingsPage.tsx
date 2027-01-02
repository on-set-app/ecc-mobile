import type { Href } from 'expo-router';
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
  NativeHeader,
  ScreenShell,
  type HeaderItem,
  Stack,
  Text,
  useScrollUnderNavBar,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { useTabBarInset } from '@/src/design/use-tab-bar-inset';
import { space } from '@/src/design/tokens';

// The bottom inset belongs to the BottomBar, which pads it itself.
const EDGES_ABOVE_BOTTOM_BAR = ['top', 'left', 'right'] as const;

// =============================================================================
// SettingsPage — the frame of Settings and the pages one step in from it
// (notifications, privacy, support, report, sign out, verification): the
// canvas with the screen enter (ScreenShell), the platform navigation bar
// (NativeHeader: the system Back, the compact title, optional bar items
// trailing; DESIGN.md, Navigation rules), then the page's scrolling body with the
// 16 margin and 24 between groups, kept above the keyboard for the pages
// with a form (support, report). A form's Submit goes in `bottomBar` (a
// BottomBar), pinned under the scrolling body: it rides on the keyboard, so
// the keyboard never covers it, with the form's one message beside it.
//
// Every route using it is listed in src/lib/native-header-routes.ts, so its
// bar is there from the first frame; Back keeps the edge swipe. On iOS 26+
// the bar is clear: the scrolling body runs beneath it and starts below it
// (useScrollUnderNavBar); a `state` is laid out below it.
//
// `backdrop` draws something behind the page over the canvas colour (unused
// today: Sign out stands on the still canvas).
// =============================================================================

export interface SettingsPageProps {
  title: string;
  /** Where Back goes when the page opened with nothing under it (NativeHeader). */
  backFallback?: Href;
  /** Bar items at the header's trailing end. */
  items?: readonly (HeaderItem | false | null | undefined)[];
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
  backFallback,
  items,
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
  const underNavBar = useScrollUnderNavBar();
  const page = (
    <ScreenShell
      underTabBar={!state}
      underNavBar={!state}
      edges={bottomBar && !state ? EDGES_ABOVE_BOTTOM_BAR : undefined}
      style={backdrop ? { backgroundColor: 'transparent' } : undefined}
    >
      <NativeHeader title={title} backFallback={backFallback} items={items} />
      {state ?? (
        <KeyboardAvoider>
          <KeyboardScrollView
            ref={scrollRef}
            scrollIndicatorInsets={tabBar.scrollIndicatorInsets}
            {...underNavBar}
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
