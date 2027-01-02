import type { NativeStackHeaderItem, NativeStackHeaderItemButton } from 'expo-router';
import type { ReactElement, ReactNode } from 'react';

import type { ConfirmSheetAction } from './components/ConfirmSheetProvider';

// =============================================================================
// Header items — what a screen puts in the platform navigation bar
// (NativeHeader, DESIGN.md, Navigation rules). Pure: no React Native.
// -----------------------------------------------------------------------------
// One description, drawn by each platform its own way:
//   - iOS: the system's bar button items (`unstable_headerRightItems`), so on
//     iOS 26 they are Liquid Glass, share one glass capsule, answer the finger
//     and collapse into the overflow menu when they do not fit. Icons are SF
//     Symbols; a "…" menu is the system menu, grown from its item.
//   - Android and web: plain ink glyphs in the solid Material header, 48 dp
//     each (the glyph the item carries), a menu through ActionMenu.
// An item with neither a symbol nor a glyph is a text item (Select, Done).
// =============================================================================

/** An SF Symbol name, as the bar items take it. */
export type HeaderSymbol = Extract<NonNullable<NativeStackHeaderItemButton['icon']>, { type: 'sfSymbol' }>['name'];

/** Draws an item's glyph in the given ink (Android and web). */
export type HeaderGlyph = (color: string) => ReactNode;

interface HeaderItemBase {
  /** What the item does: its accessibility label, and its title in the iOS overflow menu. */
  label: string;
  /** The iOS symbol. Leave out (with `glyph`) for a text item. */
  sf?: HeaderSymbol;
  /** The Android and web glyph. */
  glyph?: HeaderGlyph;
  disabled?: boolean;
}

export interface HeaderButtonItem extends HeaderItemBase {
  type: 'button';
  onPress: () => void;
  /** A toggle that is on (Save on a saved role). */
  selected?: boolean;
  /** The confirming verb of a text item (Done): semibold. */
  emphasized?: boolean;
  /** A small count (active filters). iOS 26 draws it on the item; the label says it too. */
  badge?: number;
  accessibilityHint?: string;
}

export interface HeaderMenuItem extends HeaderItemBase {
  type: 'menu';
  /** Shown at the top of the menu (iOS). */
  title?: string;
  actions: readonly ConfirmSheetAction[];
}

export interface HeaderCustomItem {
  type: 'custom';
  /** Stable key for the element. */
  key: string;
  element: ReactElement;
}

export type HeaderItem = HeaderButtonItem | HeaderMenuItem | HeaderCustomItem;

/** Drops the falsy entries a screen leaves in for items it shows only sometimes. */
export function presentItems(items: readonly (HeaderItem | false | null | undefined)[] | undefined): HeaderItem[] {
  return (items ?? []).filter((item): item is HeaderItem => Boolean(item));
}

function noop(): void {}

/**
 * The iOS bar button items for a screen's items, in reading order (the
 * navigator reverses trailing items itself, so the first one sits nearest
 * the title).
 */
export function iosBarItems(
  items: readonly HeaderItem[],
  badgeColors?: { backgroundColor: string; color: string },
): NativeStackHeaderItem[] {
  return items.map((item): NativeStackHeaderItem => {
    if (item.type === 'custom') return { type: 'custom', element: item.element };
    const icon = item.sf ? { type: 'sfSymbol' as const, name: item.sf } : undefined;
    if (item.type === 'menu') {
      return {
        type: 'menu',
        label: item.label,
        accessibilityLabel: item.label,
        icon,
        disabled: item.disabled,
        menu: {
          title: item.title,
          items: item.actions.map((action) => ({
            type: 'action' as const,
            label: action.label,
            onPress: action.onPress ?? noop,
            ...(action.icon ? { icon: { type: 'sfSymbol' as const, name: action.icon as HeaderSymbol } } : null),
            ...(action.selected ? { state: 'on' as const } : null),
            ...(action.variant === 'destructive' ? { destructive: true } : null),
          })),
        },
      };
    }
    return {
      type: 'button',
      label: item.label,
      accessibilityLabel: item.label,
      accessibilityHint: item.accessibilityHint,
      icon,
      onPress: item.onPress,
      disabled: item.disabled,
      selected: item.selected,
      ...(item.emphasized ? { variant: 'done' as const } : null),
      ...(item.badge ? { badge: { value: String(item.badge), ...(badgeColors ? { style: badgeColors } : null) } } : null),
    };
  });
}
