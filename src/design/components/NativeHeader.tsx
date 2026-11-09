import { Stack as RouterStack } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useTheme } from '../theme';
import { HeaderTextButton } from './HeaderTextButton';

// =============================================================================
// NativeHeader — opt a pushed screen into the platform navigation bar.
// -----------------------------------------------------------------------------
// DESIGN.md: the platform owns the navigation bar; it is configured, never
// redrawn. Render this once at the top of a pushed screen's JSX:
//
//   <NativeHeader title={t('settings.title')} rightAction={{ label: t('common.done'), onPress }} />
//
// The root stack (app/_layout.tsx) styles every native header: canvas
// background, no hairline, ink chevron (Back on the leading side with the
// edge swipe), Plex 17 semibold title. The title says where you are, so the
// screen does not repeat it as a big heading in its content.
//
// Text actions (Cancel, Save, Done) go in `leftAction` / `rightAction`. On
// iOS they become real UIBarButtonItems (iOS 26 glass, system hit areas,
// VoiceOver for free). A React view inside a bar item is laid out twice,
// by UIKit and by Yoga; on iOS 26 a view that does not fit the bar could
// loop that layout and freeze the screen before the header ever drew
// (TestFlight 4.1: Edit profile spun forever, Add role froze). Android and
// web render the same actions as HeaderTextButton.
//
// `left` / `right` stay for glyph buttons and menus that have no native
// item yet; on iOS they sit in a slot exactly the bar's height.
//
// Tab roots do not use this: they sit in the tab navigator and show their
// large title in content (see the tab screens).
// =============================================================================

/** iOS navigation bar content height; a bar item never grows past it. */
const IOS_BAR_ITEM_HEIGHT = 44;

export interface HeaderAction {
  label: string;
  onPress: () => void;
  /** The confirming verb of a form sheet (Save, Send, Done). */
  emphasized?: boolean;
  disabled?: boolean;
  tone?: 'primary' | 'danger';
}

interface NativeHeaderProps {
  title?: string;
  /** Leading text action replacing Back (a form sheet's Cancel). */
  leftAction?: HeaderAction;
  /** Trailing text action (Save, Done, Edit). */
  rightAction?: HeaderAction;
  /** Trailing custom item: a glyph or a menu, never a filled button. */
  right?: () => ReactNode;
  /** Leading custom item replacing Back. */
  left?: () => ReactNode;
  /** Hide the back button (first step of a modal flow that shows Cancel). */
  hideBack?: boolean;
  /** Block the swipe-back gesture (unsaved input, in-flight upload). */
  gestureEnabled?: boolean;
  /** Custom title view (avatar + name, a role switcher). Keep it one line. */
  titleView?: () => ReactNode;
}

const isIOS = Platform.OS === 'ios';

/** Pins a custom bar view to the bar's height on iOS (see the header note). */
function barSlot(render: (() => ReactNode) | undefined): (() => ReactNode) | undefined {
  if (!render || !isIOS) return render;
  return function BarSlot() {
    return <View style={{ height: IOS_BAR_ITEM_HEIGHT, justifyContent: 'center' }}>{render()}</View>;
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
  const { i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');

  const nativeItem = (action: HeaderAction) => ({
    type: 'button' as const,
    label: action.label,
    onPress: action.onPress,
    disabled: action.disabled,
    variant: action.emphasized ? ('done' as const) : ('plain' as const),
    ...(action.tone === 'danger' ? { tintColor: theme.danger } : null),
  });
  const textButton = (action: HeaderAction) =>
    function HeaderActionButton() {
      return <HeaderTextButton {...action} />;
    };

  const leftOptions = leftAction
    ? isIOS
      ? { unstable_headerLeftItems: () => [nativeItem(leftAction)] }
      : { headerLeft: textButton(leftAction) }
    : // The JS stack on web ignores headerBackVisible, so hiding Back also
      // replaces the leading slot with nothing.
      { headerLeft: barSlot(left) ?? (hideBack ? () => null : undefined) };

  const rightOptions = rightAction
    ? isIOS
      ? { unstable_headerRightItems: () => [nativeItem(rightAction)] }
      : { headerRight: textButton(rightAction) }
    : { headerRight: barSlot(right) };

  return (
    <RouterStack.Screen
      options={{
        headerShown: true,
        title: title ?? '',
        headerTitle: titleView,
        ...leftOptions,
        ...rightOptions,
        headerBackVisible: hideBack || leftAction ? false : undefined,
        gestureEnabled,
      }}
    />
  );
}
