import { MenuView } from '@expo/ui/community/menu';
import type { ReactNode } from 'react';
import { Platform, Pressable, View, type StyleProp, type ViewStyle } from 'react-native';

import { useConfirmSheet, type ConfirmSheetAction } from './ConfirmSheetProvider';
import { menuActionsOf } from './menu-actions';

export { menuActionsOf };

// =============================================================================
// ActionMenu — a "…" menu that grows from its own button (DESIGN.md,
// Materials): the system menu, glass on iOS 26+, anchored to the button that
// opened it, and a dropdown from the button on Android. A long-press menu
// (`longPress`) is the system context menu: the row lifts and the rest dims.
//
// The trigger is drawn by the caller (a RoundButton, a row) with no onPress
// of its own: the menu owns the tap. Its label stays for screen readers.
// Actions take the shape the bottom-sheet menu took (ConfirmSheetAction): a
// destructive action is red, the current choice is ticked, the icon is an
// SF Symbol. A detail line has no place in a system menu and is dropped.
// =============================================================================

export interface ActionMenuProps {
  /** Shown at the top of the menu (iOS). */
  title?: string;
  actions: readonly ConfirmSheetAction[];
  /**
   * Open on a long press (a context menu) instead of a tap. The trigger takes
   * no touch of its own, so a row that also opens on a tap cannot be one: on
   * Android a pressable child takes the touch from the menu's own pressable.
   * Such rows keep the bottom-sheet menu on their long press.
   */
  longPress?: boolean;
  /** Called just before the menu opens on a tap where the platform says so (Android). */
  onOpen?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
  /** The trigger, without an onPress: the menu answers the tap. */
  children: ReactNode;
}

const NATIVE_MENU = Platform.OS === 'ios' || Platform.OS === 'android';

export function ActionMenu({ title, actions, longPress = false, onOpen, style, testID, children }: ActionMenuProps) {
  const confirmSheet = useConfirmSheet();
  if (!NATIVE_MENU) {
    // Web: the bottom-sheet menu, as before.
    const open = () => confirmSheet.show({ presentation: 'menu', title: title ?? '', actions: [...actions] });
    return (
      <Pressable
        style={style}
        testID={testID}
        onPress={longPress ? undefined : open}
        onLongPress={longPress ? open : undefined}
      >
        <View pointerEvents="none">{children}</View>
      </Pressable>
    );
  }
  return (
    <MenuView
      title={title}
      actions={menuActionsOf(actions)}
      shouldOpenOnLongPress={longPress}
      onOpenMenu={onOpen}
      onPressAction={({ nativeEvent }) => actions[Number(nativeEvent.event)]?.onPress?.()}
      style={style}
      testID={testID}
    >
      {/* The trigger draws only: the menu takes the touch. */}
      <View pointerEvents="none">{children}</View>
    </MenuView>
  );
}
