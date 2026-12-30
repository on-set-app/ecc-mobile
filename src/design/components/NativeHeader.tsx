import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import {
  Stack as RouterStack,
  useFocusEffect,
  useNavigation,
  useRouter,
  type Href,
  type NativeStackNavigationOptions,
} from 'expo-router';
import { useCallback, useLayoutEffect, useMemo, useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, Platform, Pressable, View } from 'react-native';

import { mirrorForDirection } from '../../i18n/direction';
import { useLayoutDirection } from '../../i18n/layout-direction-context';
import { iosBarItems, presentItems, type HeaderButtonItem, type HeaderItem } from '../header-items';
import { ChevronDownGlyph } from '../icons/glyphs';
import { MIN_TOUCH_TARGET, radius, space } from '../tokens';
import { useTheme } from '../theme';
import { ActionMenu } from './ActionMenu';
import type { ConfirmSheetAction } from './ConfirmSheetProvider';
import { HeaderTextButton } from './HeaderTextButton';
import { Text } from './Text';

export type { HeaderItem } from '../header-items';

// =============================================================================
// NativeHeader — the screen's navigation bar: the platform's own (DESIGN.md,
// Navigation rules). Render it once, anywhere in the screen's JSX; it draws
// nothing in the page and sets the bar of the route it is in.
//
//   <NativeHeader title={t('settings.title')} backFallback="/(tabs)/me" />
//   <NativeHeader title={t('roles.detail.title')} items={[{ type: 'button', … }]} />
//
// The bar itself is styled once for every screen (useNativeHeaderStyle): on
// iOS 26+ the Back chevron and the items are the system's Liquid Glass; on
// Android the solid Material header. Back is the system's, with the edge
// swipe, and reads "Back" for screen readers. A tab root's bar belongs to
// its tab's stack (TabRootStack): the large title, collapsing into the bar
// on scroll.
//
// Which routes show the bar is decided before they open
// (src/lib/native-header-routes.ts), never from inside the screen: a bar
// that appears after the first frame moves the page. Never in a modal route:
// switching the native header on inside a modal froze the screen on iPhone;
// those use SheetHeader (src/design/modal-routes.test.ts holds it).
// =============================================================================

export interface HeaderTitleMenu {
  title?: string;
  actions: readonly ConfirmSheetAction[];
  accessibilityHint: string;
}

export interface NativeHeaderProps {
  title: string;
  /** Trailing items, nearest the title first. Falsy entries are skipped. */
  items?: readonly (HeaderItem | false | null | undefined)[];
  /**
   * Where Back goes when the screen opened with nothing under it (a link
   * opened from a notification). The system Back is there whenever the stack
   * can pop; otherwise a Back item replaces the screen with this route.
   */
  backFallback?: Href;
  /** A leading item in place of Back (Cancel on step 1 of a flow). */
  leading?: HeaderButtonItem;
  /** The title opens a menu of what the screen shows (the board's role switcher). */
  titleMenu?: HeaderTitleMenu;
  /**
   * A view in the title's place (the chat thread: the other person's photo
   * and name). `key` says when it changed: the bar keeps the element it was
   * given until then. `title` stays the screen's name for screen readers.
   */
  titleView?: { key: string; element: ReactElement };
}

const GLYPH_BOX = MIN_TOUCH_TARGET;
const TITLE_CHEVRON = 16;
const BACK_ARROW = 24;
const BADGE = 16;

/** What the bar redraws for; callbacks are read from the latest render. */
function itemSignature(item: HeaderItem | undefined): string {
  if (!item) return '';
  if (item.type === 'custom') return `custom:${item.key}`;
  const base = `${item.type}:${item.label}:${item.sf ?? ''}:${item.disabled ? 1 : 0}`;
  if (item.type === 'menu') {
    return `${base}:${item.title ?? ''}:${item.actions
      .map((a) => `${a.label}/${a.variant ?? ''}/${a.selected ? 1 : 0}/${a.icon ?? ''}`)
      .join('|')}`;
  }
  return `${base}:${item.selected ? 1 : 0}:${item.emphasized ? 1 : 0}:${item.badge ?? 0}`;
}

/**
 * The screen's items as it last rendered them. The bar keeps its options
 * until the items change (their signatures), while the screen's callbacks
 * change every render: a press is answered from here.
 */
class LatestItems {
  private trailing: readonly HeaderItem[] = [];
  private lead: readonly HeaderItem[] = [];
  private titleMenu: HeaderTitleMenu | undefined;

  update(trailing: readonly HeaderItem[], lead: readonly HeaderItem[], titleMenu: HeaderTitleMenu | undefined) {
    this.trailing = trailing;
    this.lead = lead;
    this.titleMenu = titleMenu;
  }

  press(side: 'trailing' | 'lead', index: number, actionIndex?: number): void {
    const item = (side === 'trailing' ? this.trailing : this.lead)[index];
    if (item?.type === 'button') item.onPress();
    else if (item?.type === 'menu' && actionIndex !== undefined) item.actions[actionIndex]?.onPress?.();
  }

  pressTitleMenu(actionIndex: number): void {
    this.titleMenu?.actions[actionIndex]?.onPress?.();
  }
}

export function NativeHeader({ title, items, backFallback, leading, titleMenu, titleView }: NativeHeaderProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  const direction = useLayoutDirection();

  const trailing = presentItems(items);
  // Nothing under the screen: the system would draw no Back, so one stands in.
  const fallbackBack: HeaderButtonItem | undefined =
    !leading && backFallback && !navigation.canGoBack()
      ? {
          type: 'button',
          label: t('common.back'),
          sf: 'chevron.backward',
          glyph: (color) => (
            <MaterialIcons
              name="arrow-back"
              size={BACK_ARROW}
              color={color}
              style={mirrorForDirection(direction)}
            />
          ),
          onPress: () => router.replace(backFallback),
        }
      : undefined;
  const lead = leading ?? fallbackBack;

  // Android's own back, with nothing under the screen, goes where Back does
  // instead of leaving the app.
  const fallbackHref = fallbackBack ? backFallback : undefined;
  useFocusEffect(
    useCallback(() => {
      if (Platform.OS !== 'android' || !fallbackHref) return undefined;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        router.replace(fallbackHref);
        return true;
      });
      return () => sub.remove();
    }, [fallbackHref, router]),
  );

  // The bar keeps the options it was given until the items change (the keys
  // below); a press reaches the screen's latest callbacks through `latest`.
  const leadItems: readonly HeaderItem[] = lead ? [lead] : [];
  const [latest] = useState(() => new LatestItems());
  useLayoutEffect(() => {
    latest.update(trailing, leadItems, titleMenu);
  });

  const trailingKey = trailing.map(itemSignature).join('§');
  const leadKey = `${itemSignature(lead)}:${direction}`;
  const titleMenuKey = titleMenu
    ? `${titleMenu.title ?? ''}:${titleMenu.accessibilityHint}:${titleMenu.actions
        .map((a) => `${a.label}/${a.selected ? 1 : 0}`)
        .join('|')}`
    : '';

  const options = useMemo((): NativeStackNavigationOptions => {
    // Each press goes to the item as the screen last rendered it.
    const right = trailing.map((item, index): HeaderItem => {
      if (item.type === 'button') return { ...item, onPress: () => latest.press('trailing', index) };
      if (item.type !== 'menu') return item;
      return {
        ...item,
        actions: item.actions.map((action, at) => ({
          ...action,
          onPress: () => latest.press('trailing', index, at),
        })),
      };
    });
    const left = leadItems.map((item, index): HeaderItem => {
      if (item.type !== 'button') return item;
      return { ...item, onPress: () => latest.press('lead', index) };
    });
    const menu = titleMenu;
    const custom = titleView?.element;
    const headerTitle: NativeStackNavigationOptions['headerTitle'] = custom
      ? () => custom
      : menu
        ? () => (
            <HeaderTitleMenuButton
              title={title}
              menu={{
                ...menu,
                actions: menu.actions.map((action, index) => ({
                  ...action,
                  onPress: () => latest.pressTitleMenu(index),
                })),
              }}
            />
          )
        : undefined;
    const shared: NativeStackNavigationOptions = {
      title,
      headerTitle,
      headerBackVisible: left.length > 0 ? false : undefined,
    };
    if (Platform.OS === 'ios') {
      return {
        ...shared,
        unstable_headerRightItems: right.length > 0 ? () => iosBarItems(right, badgeColors(theme)) : undefined,
        unstable_headerLeftItems: left.length > 0 ? () => iosBarItems(left) : undefined,
      };
    }
    return {
      ...shared,
      headerRight: right.length > 0 ? () => <PlainHeaderItems items={right} /> : undefined,
      headerLeft: left.length > 0 ? () => <PlainHeaderItems items={left} /> : undefined,
    };
    // The keys say when the items changed; callbacks are read when pressed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, trailingKey, leadKey, titleMenuKey, titleView?.key, theme]);

  return <RouterStack.Screen options={options} />;
}

function badgeColors(theme: ReturnType<typeof useTheme>) {
  return { backgroundColor: theme.accent, color: theme.accentContrast };
}

// -----------------------------------------------------------------------------
// Android and web: the items as plain ink glyphs (or text) in the solid bar.
// -----------------------------------------------------------------------------

function PlainHeaderItems({ items }: { items: readonly HeaderItem[] }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {items.map((item, index) =>
        item.type === 'custom' ? (
          <View key={item.key}>{item.element}</View>
        ) : (
          <PlainHeaderItem key={`${item.type}-${index}`} item={item} />
        ),
      )}
    </View>
  );
}

function PlainHeaderItem({ item }: { item: Exclude<HeaderItem, { type: 'custom' }> }) {
  const theme = useTheme();
  const ink = item.disabled ? theme.text.tertiary : theme.text.primary;
  if (!item.glyph) {
    // A text item (Select, Done, Cancel).
    return item.type === 'button' ? (
      <HeaderTextButton
        label={item.label}
        onPress={item.onPress}
        emphasized={item.emphasized}
        disabled={item.disabled}
        accessibilityHint={item.accessibilityHint}
      />
    ) : null;
  }
  const glyph = (
    <View style={{ width: GLYPH_BOX, height: GLYPH_BOX, alignItems: 'center', justifyContent: 'center' }}>
      {item.glyph(ink)}
      {item.type === 'button' && item.badge ? (
        <View
          pointerEvents="none"
          importantForAccessibility="no-hide-descendants"
          style={{
            position: 'absolute',
            top: space[1],
            end: space[1],
            minWidth: BADGE,
            height: BADGE,
            paddingHorizontal: 3,
            borderRadius: radius.pill,
            backgroundColor: theme.accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text variant="caption" compact tabular style={{ color: theme.accentContrast }}>
            {item.badge}
          </Text>
        </View>
      ) : null}
    </View>
  );
  if (item.type === 'menu') {
    return (
      <ActionMenu title={item.title} actions={item.actions}>
        <View
          accessible
          accessibilityRole="button"
          accessibilityLabel={item.label}
          accessibilityState={{ disabled: item.disabled }}
        >
          {glyph}
        </View>
      </ActionMenu>
    );
  }
  return (
    <Pressable
      onPress={item.onPress}
      disabled={item.disabled}
      accessibilityRole="button"
      accessibilityLabel={item.label}
      accessibilityHint={item.accessibilityHint}
      accessibilityState={{ disabled: item.disabled, selected: item.selected }}
      android_ripple={{ color: theme.ripple, borderless: true, radius: GLYPH_BOX / 2 }}
      style={{ borderRadius: radius.pill }}
    >
      {glyph}
    </Pressable>
  );
}

// -----------------------------------------------------------------------------
// The title as a menu button (the board's role switcher): the title and a
// down chevron, the system menu grown from it (ActionMenu). The trigger has
// no tap of its own and keeps its label.
// -----------------------------------------------------------------------------

function HeaderTitleMenuButton({ title, menu }: { title: string; menu: HeaderTitleMenu }) {
  const theme = useTheme();
  return (
    <ActionMenu title={menu.title} actions={menu.actions}>
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityHint={menu.accessibilityHint}
        style={{
          minHeight: MIN_TOUCH_TARGET,
          flexDirection: 'row',
          alignItems: 'center',
          gap: space[1],
          paddingHorizontal: space[1],
        }}
      >
        <Text variant="headline" uiDirection numberOfLines={1} style={{ flexShrink: 1, color: theme.text.primary }}>
          {title}
        </Text>
        <ChevronDownGlyph size={TITLE_CHEVRON} color={theme.text.primary} />
      </View>
    </ActionMenu>
  );
}
