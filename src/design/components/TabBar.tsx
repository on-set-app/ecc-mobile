import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { BottomTabBarHeightCallbackContext, type BottomTabBarProps } from 'expo-router/js-tabs';
import { use, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { MaterialSurface, useMaterialKind } from '@/components/ui/chrome-material';
import { useMotionAllowed } from '@/hooks/use-motion-allowed';
import { useIsRtl } from '@/src/i18n/layout-direction-context';
import { isTabSelected } from '@/src/lib/icon-motion';
import { MaterialKinds } from '@/src/lib/material';
import {
  FLOATING_TAB_BAR_HEIGHT,
  floatingTabBarFrame,
  lensOffset,
  TAB_BAR_PADDING,
  tabBarFloats,
} from '@/src/lib/tab-bar-layout';
import { describeNavState, navTrace } from '@/src/lib/nav-trace';
import { TAB_ICONS, tabIconStroke, type TabIconRoute } from '@/src/lib/tab-icons';

import { useTheme } from '../theme';
import { motion, space } from '../tokens';
import { AnimatedIcon } from './AnimatedIcon';
import { Text } from './Text';

// =============================================================================
// TabBar — the floating glass capsule with the sliding lens (DESIGN.md,
// Navigation). The app's own `tabBar` for the tab navigator, so the lens can
// move between items. TabBarCapsule is the bar alone, which the pushed
// screens that keep the bar draw too (NavScreenTabBar).
// -----------------------------------------------------------------------------
// The capsule is a MaterialSurface (`bar` tone): the system's regular Liquid
// Glass on iOS 26+, interactive, so the glass answers the finger, and its
// solid twin elsewhere. Rows scroll beneath it (ScreenShell `underTabBar`
// and the tab screens' own scroll views pad for it), so the glass has the
// content to show. On glass the labels are `text.primary`, which the bar's
// thin veil keeps legible over any content; on the solid twin they keep
// the design's muted `text.secondary`. The selected tab sits on the lens, a warm highlight one
// item wide that glides from tab to tab with the glass spring; with motion
// not allowed (Reduce Motion on) it jumps. Ink selects
// too: the selected item's outline glyph draws a heavier stroke and its label
// and glyph take the lens ink, so the selection never rests on the lens
// colour alone.
//
// Geometry is src/lib/tab-bar-layout.ts (tested). On iOS and Android the bar
// floats over the screens; on web it docks in the layout flow. The measured
// height goes to the navigator, which hands it to every screen through
// useTabBarInset().
// =============================================================================

export interface TabBarItem {
  /** The tab's route name under app/(tabs). */
  readonly route: TabIconRoute;
  /** The short bar label. */
  readonly label: string;
  /** The full name, read by screen readers (often the same as the label). */
  readonly accessibilityLabel: string;
}

const ICON_SIZE = 25;
const ITEM_RADIUS = 28;
const [x1, y1, x2, y2] = motion.easing.spring;
const LENS_EASING = Easing.bezier(x1, y1, x2, y2);

export function TabBar({
  state,
  emitter,
  navigateToTab,
  insets,
  items,
}: BottomTabBarProps & { items: readonly TabBarItem[] }) {
  const onHeightChange = use(BottomTabBarHeightCallbackContext);
  const focusedKey = state.routes[state.index]?.key;

  const entries: TabBarEntry[] = [];
  for (const item of items) {
    const route = state.routes.find((r) => r.name === item.route);
    if (!route) continue;
    // The tab navigator's own state, not screen focus: a screen pushed
    // over the tabs must not read as a fresh selection.
    const focused = isTabSelected({ focusedRouteKey: focusedKey, routeKey: route.key });
    entries.push({
      ...item,
      key: route.key,
      selected: focused,
      onPress: () => {
        const event = emitter.emit({
          type: 'tabPress',
          target: route.key,
          canPreventDefault: true,
        });
        const navigate = !focused && !event.defaultPrevented;
        navTrace('tab:press', {
          tab: route.name,
          focused,
          prevented: event.defaultPrevented,
          navigate,
          nav: describeNavState(state as never),
        });
        if (navigate) navigateToTab(route.key);
      },
      onLongPress: () => {
        emitter.emit({ type: 'tabLongPress', target: route.key });
      },
    });
  }

  return (
    <TabBarCapsule
      entries={entries}
      safeAreaBottom={insets.bottom}
      safeAreaLeft={insets.left}
      safeAreaRight={insets.right}
      onHeightChange={onHeightChange ?? undefined}
    />
  );
}

/** One tab of the capsule, with what a press does. */
export interface TabBarEntry extends TabBarItem {
  readonly key: string;
  readonly selected: boolean;
  readonly onPress: () => void;
  readonly onLongPress?: () => void;
}

/**
 * The capsule itself, for the tab navigator (TabBar) and for the pushed
 * screens that keep the bar (NavScreenTabBar). The lens sits under the one
 * selected entry, or hides when none is.
 */
export function TabBarCapsule({
  entries,
  safeAreaBottom,
  safeAreaLeft,
  safeAreaRight,
  onHeightChange,
}: {
  entries: readonly TabBarEntry[];
  safeAreaBottom: number;
  safeAreaLeft: number;
  safeAreaRight: number;
  onHeightChange?: (height: number) => void;
}) {
  const theme = useTheme();
  const rtl = useIsRtl();
  const motionAllowed = useMotionAllowed();
  const [contentWidth, setContentWidth] = useState(0);
  const floats = tabBarFloats(Platform.OS);
  // Unselected labels: full ink on glass, the muted ink on the solid twin.
  const restingInk = useMaterialKind('bar') === MaterialKinds.Solid ? theme.text.secondary : theme.text.primary;
  const { width: windowWidth } = useWindowDimensions();

  const frame = floatingTabBarFrame({
    windowWidth,
    safeAreaBottom,
    safeAreaLeft,
    safeAreaRight,
  });
  const selected = entries.findIndex((entry) => entry.selected);
  const itemWidth = entries.length > 0 ? contentWidth / entries.length : 0;
  const target = lensOffset({ index: selected, itemWidth, rtl });

  const offset = useSharedValue(target);
  // Glide only when the selection moves. The first layout (width 0 to the
  // real width), a rotation or a direction change snaps the lens in place.
  const glideFrom = useRef<number | null>(null);
  useEffect(() => {
    const from = glideFrom.current;
    const glides = motionAllowed && from !== null && from >= 0 && selected >= 0 && from !== selected;
    glideFrom.current = itemWidth > 0 ? selected : null;
    offset.value = glides
      ? withTiming(target, { duration: motion.duration.lens, easing: LENS_EASING })
      : target;
  }, [offset, target, selected, itemWidth, motionAllowed]);
  const lensStyle = useAnimatedStyle(() => ({ transform: [{ translateX: offset.value }] }));

  const onLayout = (e: LayoutChangeEvent) => {
    onHeightChange?.(e.nativeEvent.layout.height);
  };
  const onRowLayout = (e: LayoutChangeEvent) => {
    setContentWidth(e.nativeEvent.layout.width);
  };

  return (
    <View
      onLayout={onLayout}
      style={
        floats
          ? {
              position: 'absolute',
              start: frame.sideInset,
              end: frame.sideInset,
              bottom: frame.bottom,
            }
          : {
              backgroundColor: theme.bg,
              paddingTop: space[2],
              paddingBottom: Math.max(safeAreaBottom, space[3]),
              paddingHorizontal: frame.sideInset,
            }
      }
    >
      <MaterialSurface
        tone="bar"
        shadow="bar"
        cornerRadius={frame.cornerRadius}
        role="tablist"
        interactive
        style={styles.capsule}
      >
        <View onLayout={onRowLayout} style={styles.row}>
          {selected >= 0 && itemWidth > 0 ? (
            <Lens width={itemWidth} style={lensStyle} />
          ) : null}
          {entries.map((entry) => {
            const focused = entry.selected;
            const ink = focused ? theme.lens.ink : restingInk;
            return (
              <Pressable
                key={entry.key}
                role="tab"
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={entry.accessibilityLabel}
                onPressIn={() => {
                  navTrace('tab:pressIn', { tab: entry.route });
                  if (process.env.EXPO_OS === 'ios') {
                    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }
                }}
                onPress={entry.onPress}
                onLongPress={entry.onLongPress}
                style={styles.item}
              >
                <AnimatedIcon trigger={focused}>
                  <TabIcon route={entry.route} selected={focused} color={ink} />
                </AnimatedIcon>
                <Text
                  variant="tabLabel"
                  weight={focused ? '700' : '500'}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.85}
                  maxFontSizeMultiplier={1.3}
                  style={[styles.label, { color: ink }]}
                >
                  {entry.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </MaterialSurface>
    </View>
  );
}

/** The design's line glyph for a tab: the same outline, heavier when selected. */
function TabIcon({ route, selected, color }: { route: TabIconRoute; selected: boolean; color: string }) {
  return (
    <Svg width={ICON_SIZE} height={ICON_SIZE} viewBox="0 0 24 24" fill="none">
      <Path
        d={TAB_ICONS[route]}
        stroke={color}
        strokeWidth={tabIconStroke(selected)}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

/** The selected tab's highlight. Gradient over glass, flat on the solid twin. */
function Lens({ width, style }: { width: number; style: ReturnType<typeof useAnimatedStyle> }) {
  const theme = useTheme();
  const rtl = useIsRtl();
  const solid = useMaterialKind('bar') === MaterialKinds.Solid;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.lens,
        {
          width,
          borderColor: theme.lens.edge,
          backgroundColor: solid ? theme.lens.solid : undefined,
        },
        style,
      ]}
    >
      {solid ? null : (
        <LinearGradient
          colors={[theme.lens.start, theme.lens.end]}
          start={{ x: rtl ? 1 : 0, y: 0 }}
          end={{ x: rtl ? 0 : 1, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  capsule: {
    padding: TAB_BAR_PADDING,
  },
  row: {
    flexDirection: 'row',
    minHeight: FLOATING_TAB_BAR_HEIGHT - 2 * TAB_BAR_PADDING,
  },
  lens: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    start: 0,
    borderRadius: ITEM_RADIUS,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  item: {
    flex: 1,
    minHeight: FLOATING_TAB_BAR_HEIGHT - 2 * TAB_BAR_PADDING,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    paddingHorizontal: 2,
    borderRadius: ITEM_RADIUS,
  },
  label: {
    textAlign: 'center',
  },
});
