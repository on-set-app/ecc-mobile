import { Stack as RouterStack } from 'expo-router';
import type { ReactNode } from 'react';

import { HeaderTextButton } from './HeaderTextButton';

// =============================================================================
// NativeHeader — opt a PUSHED screen into the platform navigation bar.
// -----------------------------------------------------------------------------
// DESIGN.md: the platform owns the navigation bar; it is configured, never
// redrawn. Render this once at the top of a pushed screen's JSX:
//
//   <NativeHeader title={t('settings.title')} rightAction={{ label: t('common.done'), onPress }} />
//
// The root stack (app/_layout.tsx) styles every native header: canvas
// background, no hairline, ink chevron (Back on the leading side with the
// edge swipe), Plex 17 semibold title.
//
// Never in a modal route: those use SheetHeader (see its note — switching
// the native header on inside a modal froze the screen on iPhone).
// Tab roots do not use this either; they show their large title in content.
// =============================================================================

export interface HeaderAction {
  label: string;
  onPress: () => void;
  /** The confirming verb (Save, Send, Done). */
  emphasized?: boolean;
  disabled?: boolean;
  /** Request in flight (SheetHeader draws a spinner in the verb's pill). */
  busy?: boolean;
  tone?: 'primary' | 'danger';
}

interface NativeHeaderProps {
  title?: string;
  /** Leading text action replacing Back. */
  leftAction?: HeaderAction;
  /** Trailing text action (Done, Read all, Today). */
  rightAction?: HeaderAction;
  /** Trailing custom item: a glyph or a menu, never a filled button. */
  right?: () => ReactNode;
  /** Leading custom item replacing Back. */
  left?: () => ReactNode;
  /** Hide the back button. */
  hideBack?: boolean;
  /** Block the swipe-back gesture (unsaved input, in-flight upload). */
  gestureEnabled?: boolean;
  /** Custom title view (avatar + name, a role switcher). Keep it one line. */
  titleView?: () => ReactNode;
}

function actionButton(action: HeaderAction) {
  return function HeaderActionButton() {
    return <HeaderTextButton {...action} />;
  };
}

export function NativeHeader({
  title,
  leftAction,
  rightAction,
  right,
  left,
  hideBack,
  gestureEnabled,
  titleView,
}: NativeHeaderProps) {
  const leading = leftAction ? actionButton(leftAction) : left;
  const trailing = rightAction ? actionButton(rightAction) : right;
  return (
    <RouterStack.Screen
      options={{
        headerShown: true,
        title: title ?? '',
        headerRight: trailing,
        headerTitle: titleView,
        // The JS stack on web ignores headerBackVisible, so hiding Back also
        // replaces the leading slot with nothing.
        headerLeft: leading ?? (hideBack ? () => null : undefined),
        headerBackVisible: hideBack ? false : undefined,
        gestureEnabled,
      }}
    />
  );
}
