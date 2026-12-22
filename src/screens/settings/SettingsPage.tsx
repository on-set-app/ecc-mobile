import type { ReactNode, Ref } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  View,
  type ScrollViewInstance,
  type ScrollViewProps,
} from 'react-native';

import { Button, KeyboardAvoider, ScreenHeader, ScreenShell, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';

// =============================================================================
// SettingsPage — the frame of Settings and the pages one step in from it
// (notifications, privacy, support, report, sign out, verification): the
// canvas with the screen enter (ScreenShell), the header drawn in the page
// (round Back leading, the compact title, optional round buttons trailing;
// DESIGN.md, Navigation rules), then the page's scrolling body with the
// 16 margin and 24 between groups, kept above the keyboard for the pages
// with a form (support, report).
//
// These pages hide the native bar (the root stack's default), so Back reads
// first for screen readers and the edge swipe still pops the stack.
//
// `backdrop` draws a moving texture behind the page (Sign out, in the auth
// glass style); the canvas colour stays under it.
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
  /** Drawn behind the whole page, over the canvas (a TextureBackdrop). */
  backdrop?: ReactNode;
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
  children,
}: SettingsPageProps) {
  const theme = useTheme();
  const page = (
    <ScreenShell style={backdrop ? { backgroundColor: 'transparent' } : undefined}>
      <ScreenHeader
        title={title}
        onBack={onBack}
        actions={actions}
        style={{ paddingHorizontal: space[4], paddingTop: space[2] }}
      />
      {state ?? (
        <KeyboardAvoider>
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            {...scrollProps}
            contentContainerStyle={{
              paddingHorizontal: space[4],
              paddingTop: space[3],
              paddingBottom: space[16],
              gap: space[6],
            }}
          >
            {children}
          </ScrollView>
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
