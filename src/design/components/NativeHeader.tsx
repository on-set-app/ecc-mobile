import { Stack as RouterStack } from 'expo-router';
import type { ReactNode } from 'react';

// =============================================================================
// NativeHeader — opt a pushed screen into the platform navigation bar.
// -----------------------------------------------------------------------------
// DESIGN.md: the platform owns the navigation bar; it is configured, never
// redrawn. Render this once at the top of a pushed screen's JSX:
//
//   <NativeHeader title={t('settings.title')} right={<HeaderTextButton … />} />
//
// The root stack (app/_layout.tsx) styles every native header: canvas
// background, no hairline, ink chevron (Back on the leading side with the
// edge swipe), Plex 17 semibold title. The title says where you are, so the
// screen does not repeat it as a big heading in its content.
//
// Tab roots do not use this: they sit in the tab navigator and show their
// large title in content (see the tab screens).
// =============================================================================

interface NativeHeaderProps {
  title?: string;
  /** Trailing bar items: plain text or a glyph, never a filled button. */
  right?: () => ReactNode;
  /** Leading bar item replacing Back (a form sheet's Cancel). */
  left?: () => ReactNode;
  /** Hide the back button (first step of a modal flow that shows Cancel). */
  hideBack?: boolean;
  /** Block the swipe-back gesture (unsaved input, in-flight upload). */
  gestureEnabled?: boolean;
  /** Custom title view (avatar + name, a role switcher). Keep it one line. */
  titleView?: () => ReactNode;
}

export function NativeHeader({ title, right, left, hideBack, gestureEnabled, titleView }: NativeHeaderProps) {
  return (
    <RouterStack.Screen
      options={{
        headerShown: true,
        title: title ?? '',
        headerRight: right,
        headerTitle: titleView,
        // The JS stack on web ignores headerBackVisible, so hiding Back also
        // replaces the leading slot with nothing.
        headerLeft: left ?? (hideBack ? () => null : undefined),
        headerBackVisible: hideBack ? false : undefined,
        gestureEnabled,
      }}
    />
  );
}
