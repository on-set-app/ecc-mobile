import type { MenuAction } from '@expo/ui/community/menu';

import type { ConfirmSheetAction } from './ConfirmSheetProvider';

// The system menu's actions (ActionMenu), keyed by position, from the shape
// the bottom-sheet menu takes (ConfirmSheetAction): a destructive action is
// red, the current choice is ticked, the icon is an SF Symbol. A detail line
// has no place in a system menu and is dropped. Kept free of React Native so
// the logic tests can read it.
export function menuActionsOf(actions: readonly ConfirmSheetAction[]): MenuAction[] {
  return actions.map((action, index) => ({
    id: String(index),
    title: action.label,
    ...(action.icon ? { image: action.icon } : null),
    ...(action.selected ? { state: 'on' as const } : null),
    ...(action.variant === 'destructive' ? { attributes: { destructive: true } } : null),
  }));
}
