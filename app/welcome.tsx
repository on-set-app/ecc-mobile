import { Redirect, useFocusEffect, useIsFocused, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMotionAllowed } from '@/hooks/use-motion-allowed';
import { Wordmark } from '@/src/components/Wordmark';
import { Button, MediaPanel, Text } from '@/src/design/components';
import { useToastBottomBar } from '@/src/design/components/ToastProvider';
import { WELCOME_MEDIA } from '@/src/design/intro-scrim';
import { MIN_TOUCH_TARGET, color, motion, space } from '@/src/design/tokens';
import { LAYOUT_DIRECTIONS } from '@/src/i18n/direction';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { AUTH_ROUTES } from '@/src/lib/auth-routes';
import { isIntroSeen, isSignedOutSinceLaunch, markIntroSeen } from '@/src/lib/intro';
import { welcomeOpeningSlide } from '@/src/lib/intro-gate';
import { createLeaveGuard } from '@/src/lib/leave-guard';
import {
  INTRO_SLIDES,
  introPageOffset,
  introSlideIndexAt,
  introVisualOrder,
  isCompactWelcome,
  nextIntroSlideIndex,
  welcomePrimaryAction,
  type IntroSlideKey,
} from '@/src/lib/intro-slides';
import { useSignedOutScreenGuard } from '@/src/lib/route-guard';
import { WelcomeGlow, WelcomePhoto, WelcomeScrim } from '@/src/screens/intro/WelcomeBackdrop';

// =============================================================================
// Welcome (B1) — the signed-out entry, /welcome: three photo slides under the
// "ON-SET." wordmark and Skip, with one frosted panel at the foot holding the
// page dots, the slide's title and line, Continue (Get started on the last
// slide) and Sign in. Drawn the same in light and dark: it is a photo.
// -----------------------------------------------------------------------------
//   * Get started and Skip open Create account; Sign in opens Sign in. Each
//     marks the slides seen, so later visits open on the last slide
//     (src/lib/intro-gate.ts); the first signed-out launch opens on slide 1.
//   * The photos drift slowly over the amber glow (WelcomeBackdrop); both are
//     still under the system Reduce Motion setting. They are decorative:
//     VoiceOver reads the panel.
//   * Paging: a plain paged list of photos, no auto-advance; the panel stays
//     put and shows the current slide's words. The list is always laid out
//     left to right and the photos are handed to it in visual order
//     (src/lib/intro-slides.ts): in Arabic slide 1 is the rightmost page and
//     swiping right brings the next one. Switching language re-keys the list
//     so it reopens on the same slide. Continue and the dots page for anyone
//     who cannot swipe.
//   * Large text: the panel scrolls once it no longer fits under the top row.
// A signed-in user who lands here by deep link goes to the root gate.
// =============================================================================

const PHOTOS: Record<IntroSlideKey, ImageSourcePropType> = {
  slide1: require('@/assets/images/welcome-portrait-1.webp'),
  slide2: require('@/assets/images/welcome-portrait-2.webp'),
  slide3: require('@/assets/images/welcome-portrait-3.webp'),
};

const COUNT = INTRO_SLIDES.length;
/** Dynamic Type cap for the 40 pt title; the line under it scales freely. */
const TITLE_MAX_SCALE = 1.6;
/** The panel's inset from the screen edges, and the top row's from the panel. */
const PANEL_MARGIN = 18;
const TOP_ROW_INSET = 6;
/** The top row's height as drawn: the wordmark and Skip sit centred in it. */
const TOP_ROW_HEIGHT = 60;
const PANEL_MAX_WIDTH = 560;
/** Inside the panel: its padding (compact: 16 all round) and the gaps between parts. */
const PANEL_PADDING = { top: 22, side: 17, bottom: 24 };
const DOTS_TO_TITLE = 13;
const TITLE_TO_BODY = 11;
const BODY_TO_BUTTONS = 21;
const BUTTON_GAP = 10;

export default function WelcomeRoute() {
  const access = useSignedOutScreenGuard();
  if (access.kind === 'wait') return <View style={{ flex: 1, backgroundColor: WELCOME_MEDIA.ground }} />;
  if (access.kind === 'redirect') return <Redirect href={access.href as never} />;
  return <WelcomeScreen />;
}

function WelcomeScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const direction = useLayoutDirection();
  const motionAllowed = useMotionAllowed();

  const [frame, setFrame] = useState({ width: window.width, height: window.height });
  const [index, setIndex] = useState(() =>
    welcomeOpeningSlide({ introSeen: isIntroSeen(), signedOutSinceLaunch: isSignedOutSinceLaunch(), count: COUNT }),
  );
  const pagerRef = useRef<ScrollViewInstance>(null);
  // A push takes a frame to cover this screen: a fast double tap must not
  // open two screens. Released when the screen has focus again, when the
  // push throws, or after a moment, so a push that never happened cannot
  // leave the buttons dead (src/lib/leave-guard.ts).
  const [leaving] = useState(createLeaveGuard);
  // Get started and Sign in sit where toasts appear (the done message after
  // deleting an account lands here): report their top as this screen's
  // bottom bar so a toast floats above them instead of covering Sign in.
  const reportBottomBar = useToastBottomBar();
  const focused = useIsFocused();
  const [buttonsClearance, setButtonsClearance] = useState(0);
  const measureButtons = useCallback(
    (e: LayoutChangeEvent) => {
      const view = e.currentTarget;
      if (typeof view === 'number') return;
      view.measureInWindow((_x: number, y: number) => {
        setButtonsClearance(Math.max(0, Math.round(window.height - y)));
      });
    },
    [window.height],
  );
  useEffect(() => {
    reportBottomBar(focused && buttonsClearance > 0 ? buttonsClearance : null);
    return () => reportBottomBar(null);
  }, [focused, buttonsClearance, reportBottomBar]);
  useFocusEffect(
    useCallback(() => {
      leaving.release();
    }, [leaving]),
  );

  const { width, height } = frame;
  const key = INTRO_SLIDES[index].key;
  const primary = welcomePrimaryAction(index, COUNT);
  const compact = isCompactWelcome(height, WELCOME_MEDIA.compactHeight);

  // The list is re-mounted on a language or size change. Where it opens is
  // fixed per mount — the slide showing at that moment — because a
  // `contentOffset` that changed with every swipe would scroll the list.
  const listKey = `${direction}-${width}`;
  const [opening, setOpening] = useState(() => ({ key: listKey, index }));
  if (opening.key !== listKey) setOpening({ key: listKey, index });
  const openingIndex = opening.key === listKey ? opening.index : index;
  const openingOffset = useMemo(
    () => ({ x: introPageOffset(openingIndex, COUNT, direction, width), y: 0 }),
    [openingIndex, direction, width],
  );

  const onFrameLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout;
    if (next.width !== width || next.height !== height) {
      setFrame({ width: next.width, height: next.height });
    }
  };

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = introSlideIndexAt(event.nativeEvent.contentOffset.x, width, COUNT, direction);
    if (next !== index) setIndex(next);
  };

  const goTo = (next: number) => {
    if (next < 0 || next >= COUNT || next === index) return;
    // A plain ScrollView scrolls to exactly this offset. FlatList's
    // scrollToOffset mirrors a horizontal offset whenever native
    // I18nManager.isRTL is on (the first launch of a fresh install on an
    // Arabic phone), ignoring the LTR wrapper: in Arabic, Continue on
    // slide 2 then went back to slide 1.
    pagerRef.current?.scrollTo({
      x: introPageOffset(next, COUNT, direction, width),
      y: 0,
      animated: motionAllowed,
    });
    // An animated scroll reports its own progress (onScroll); a jump is final.
    if (!motionAllowed) setIndex(next);
    // The button keeps VoiceOver's focus, so the new slide's title is read
    // out (TalkBack hears it through the panel's live region).
    if (Platform.OS === 'ios') {
      AccessibilityInfo.announceForAccessibility(t(`auth.welcome.${INTRO_SLIDES[next].key}.title`));
    }
  };
  const goNext = () => goTo(nextIntroSlideIndex(index, COUNT));

  // Skip, Get started and Sign in: the slides are done on this device.
  const leave = (href: string) => {
    if (!leaving.tryStart()) return;
    void markIntroSeen();
    try {
      router.push(href as never);
    } catch (err) {
      leaving.release();
      throw err;
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: WELCOME_MEDIA.ground }} onLayout={onFrameLayout}>
      <StatusBar style="light" />
      <WelcomeGlow />

      {/* The pager is left-to-right in both languages; see intro-slides.ts. */}
      <View style={{ flex: 1, direction: LAYOUT_DIRECTIONS.LTR }}>
        <ScrollView
          // Re-mounted on a language or size change, reopening on the same slide.
          key={listKey}
          ref={pagerRef}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          // Starts on the right page in the first frame: in Arabic slide 1
          // is the last page. A ScrollView takes the offset as given, with
          // no RTL mirroring (see goTo).
          contentOffset={openingOffset}
          onScroll={onScroll}
          scrollEventThrottle={16}
        >
          {introVisualOrder(COUNT, direction).map((slideIndex) => {
            const slide = INTRO_SLIDES[slideIndex].key;
            return <WelcomePhoto key={slide} id={slide} photo={PHOTOS[slide]} width={width} height={height} />;
          })}
        </ScrollView>
      </View>

      <WelcomeGlow over />
      <WelcomeScrim />

      <View
        pointerEvents="box-none"
        style={[
          StyleSheet.absoluteFill,
          {
            paddingTop: insets.top + space[2],
            paddingBottom: Math.max(space[6], insets.bottom),
            paddingHorizontal: PANEL_MARGIN,
          },
        ]}
      >
        <View
          pointerEvents="box-none"
          style={{
            minHeight: TOP_ROW_HEIGHT,
            paddingHorizontal: TOP_ROW_INSET,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: space[3],
          }}
        >
          <Wordmark />
          <Button
            label={t('auth.welcome.skip')}
            accessibilityLabel={t('auth.welcome.skipA11y')}
            variant="mediaPill"
            size="sm"
            onPress={() => leave(AUTH_ROUTES.SignUp)}
          />
        </View>

        {/* The photo shows here; swipes on it page the slides. */}
        <View pointerEvents="none" style={{ flex: 1, minHeight: space[6] }} />

        {/* Sized to the panel; it scrolls only when large text outgrows the screen. */}
        <ScrollView
          style={{ flexGrow: 0, flexShrink: 1 }}
          contentContainerStyle={{ alignItems: 'center' }}
          bounces={false}
          showsVerticalScrollIndicator={false}
        >
          <MediaPanel
            style={{
              width: '100%',
              maxWidth: PANEL_MAX_WIDTH,
              paddingTop: compact ? space[4] : PANEL_PADDING.top,
              paddingHorizontal: compact ? space[4] : PANEL_PADDING.side,
              paddingBottom: compact ? space[4] : PANEL_PADDING.bottom,
            }}
          >
            {/* The dots: a tap pages on; for a screen reader one adjustable
                control ("Welcome slides, slide 2 of 3"), swiped up or down to
                move between the slides. Its touch box overhangs the 7 pt
                row without moving the title. */}
            <Pressable
              // Not disabled on the last slide: a screen reader still moves back.
              onPress={goNext}
              accessibilityRole="adjustable"
              accessibilityLabel={t('auth.welcome.pager')}
              accessibilityValue={{
                min: 1,
                max: COUNT,
                now: index + 1,
                text: t('auth.welcome.pageOf', { current: index + 1, total: COUNT }),
              }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(event) => {
                if (event.nativeEvent.actionName === 'increment') goTo(index + 1);
                if (event.nativeEvent.actionName === 'decrement') goTo(index - 1);
              }}
              style={{
                alignSelf: 'flex-start',
                minHeight: MIN_TOUCH_TARGET,
                minWidth: MIN_TOUCH_TARGET * 2,
                marginVertical: -(MIN_TOUCH_TARGET - WELCOME_MEDIA.dots.size) / 2,
                justifyContent: 'center',
              }}
            >
              <Dots count={COUNT} active={index} />
            </Pressable>

            <Animated.View
              // Re-keyed per slide: the new words fade in (none with motion off).
              key={key}
              entering={motionAllowed ? FadeIn.duration(motion.duration.base) : undefined}
              accessibilityLiveRegion="polite"
              style={{ marginTop: DOTS_TO_TITLE, gap: TITLE_TO_BODY }}
            >
              <Text
                variant={compact ? 'largeTitle' : 'hero'}
                accessibilityRole="header"
                maxFontSizeMultiplier={TITLE_MAX_SCALE}
                style={{ color: color.onMedia.primary }}
              >
                {t(`auth.welcome.${key}.title`)}
              </Text>
              <Text variant="callout" style={{ color: color.onMedia.body }}>
                {t(`auth.welcome.${key}.body`)}
              </Text>
            </Animated.View>

            <View onLayout={measureButtons} style={{ marginTop: BODY_TO_BUTTONS, gap: BUTTON_GAP }}>
              <Button
                label={primary === 'getStarted' ? t('auth.welcome.getStarted') : t('common.continue')}
                fullWidth
                onPress={primary === 'getStarted' ? () => leave(AUTH_ROUTES.SignUp) : goNext}
              />
              <Button
                label={t('auth.signIn.cta')}
                variant="media"
                fullWidth
                onPress={() => leave(AUTH_ROUTES.SignIn)}
              />
            </View>
          </MediaPanel>
        </ScrollView>
      </View>
    </View>
  );
}

// The row follows the layout direction, so dot 1 sits on the reading-start
// side in both languages. The current slide is a wide amber pill, the others
// faint dots: shape as well as tone.
function Dots({ count, active }: { count: number; active: number }) {
  const { size, activeWidth, gap, active: on, inactive } = WELCOME_MEDIA.dots;
  return (
    <View style={{ flexDirection: 'row', gap, alignItems: 'center' }}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{
            width: i === active ? activeWidth : size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: i === active ? on : inactive,
          }}
        />
      ))}
    </View>
  );
}
