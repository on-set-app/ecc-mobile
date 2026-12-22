import { type ImageSource } from 'expo-image';
import { Redirect, useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  FlatList,
  Pressable,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMotionAllowed } from '@/hooks/use-motion-allowed';
import { LanguageButton } from '@/src/components/FunnelHeader';
import { Button, Stack, Text } from '@/src/design/components';
import { INTRO_SCRIM } from '@/src/design/intro-scrim';
import { MIN_TOUCH_TARGET, color, radius, size, space } from '@/src/design/tokens';
import { LAYOUT_DIRECTIONS } from '@/src/i18n/direction';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { AUTH_ROUTES } from '@/src/lib/auth-routes';
import { isIntroSeen, isSignedOutSinceLaunch, markIntroSeen } from '@/src/lib/intro';
import { welcomeOpeningSlide } from '@/src/lib/intro-gate';
import {
  INTRO_SLIDES,
  introPageOffset,
  introPagePosition,
  introSlideIndexAt,
  introVisualOrder,
  isLastIntroSlide,
  nextIntroSlideIndex,
  type IntroSlideKey,
} from '@/src/lib/intro-slides';
import { useSignedOutScreenGuard } from '@/src/lib/route-guard';
import { IntroSlide, ScrimFade } from '@/src/screens/intro/IntroSlide';

// =============================================================================
// Welcome (B1) — the signed-out entry, /welcome: three full-bleed photo
// slides, each with its headline, Continue (Get started on the last) and
// Sign in, and Skip in the top corner.
// -----------------------------------------------------------------------------
//   * Get started and Skip open Create account; Sign in opens Sign in. Each
//     marks the slides seen, so later visits open on the last slide
//     (src/lib/intro-gate.ts); the first signed-out launch opens on slide 1.
//   * The photos are the app's own (assets/images/intro), drifting slowly
//     behind the scrim (MotionBackdrop); still with Reduce Motion or Motion
//     effects off. They are decorative: VoiceOver reads the headlines.
//   * Paging: a plain paged list, no auto-advance. The list is always laid
//     out left to right and the slides are handed to it in visual order
//     (src/lib/intro-slides.ts): in Arabic slide 1 is the rightmost page and
//     swiping right brings the next one. Switching language re-keys the list
//     so it reopens on the same slide. Continue and the dots page for anyone
//     who cannot swipe.
// A signed-in user who lands here by deep link goes to the root gate.
// =============================================================================

// Text-free photos; originals in docs/round-4/assets.
const PHOTOS: Record<IntroSlideKey, ImageSource> = {
  slide1: require('@/assets/images/intro/intro-01-have-a-project.webp'),
  slide2: require('@/assets/images/intro/intro-02-whats-missing.webp'),
  slide3: require('@/assets/images/intro/intro-03-time-to-meet.webp'),
};

const COUNT = INTRO_SLIDES.length;
const DOT = 6;
const DOT_ACTIVE_WIDTH = 18;

export default function WelcomeRoute() {
  const access = useSignedOutScreenGuard();
  if (access.kind === 'wait') return <View style={{ flex: 1, backgroundColor: color.slateInk }} />;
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
  // Dots, the two buttons and the gaps, until the real height is measured.
  const [chromeHeight, setChromeHeight] = useState(
    MIN_TOUCH_TARGET + size.controlLg * 2 + space[3] * 2 + insets.bottom,
  );
  const listRef = useRef<FlatList<number>>(null);
  // A push takes a frame to cover this screen: a fast double tap must not
  // open two screens. Released when the screen has focus again.
  const leaving = useRef(false);
  useFocusEffect(
    useCallback(() => {
      leaving.current = false;
    }, []),
  );

  const { width, height } = frame;
  const last = isLastIntroSlide(index, COUNT);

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
    listRef.current?.scrollToOffset({
      offset: introPageOffset(next, COUNT, direction, width),
      animated: motionAllowed,
    });
    // An animated scroll reports its own progress (onScroll); a jump is final.
    if (!motionAllowed) setIndex(next);
  };
  const goNext = () => goTo(nextIntroSlideIndex(index, COUNT));

  // Skip, Get started and Sign in: the slides are done on this device.
  const leave = (href: string) => {
    if (leaving.current) return;
    leaving.current = true;
    void markIntroSeen();
    router.push(href as never);
  };

  return (
    <View style={{ flex: 1, backgroundColor: color.slateInk }} onLayout={onFrameLayout}>
      <StatusBar style="light" />

      {/* The pager is left-to-right in both languages; see intro-slides.ts. */}
      <View style={{ flex: 1, direction: LAYOUT_DIRECTIONS.LTR }}>
        <FlatList
          // Re-mounted on a language or size change, reopening on the same slide.
          key={listKey}
          ref={listRef}
          data={introVisualOrder(COUNT, direction)}
          horizontal
          pagingEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(slideIndex) => INTRO_SLIDES[slideIndex].key}
          // Starts on the right page in the first frame: in Arabic slide 1
          // is the last page, and initialScrollIndex alone scrolls there
          // only after layout. Both name the same page.
          contentOffset={openingOffset}
          initialScrollIndex={introPagePosition(openingIndex, COUNT, direction)}
          initialNumToRender={COUNT}
          getItemLayout={(_, page) => ({ length: width, offset: width * page, index: page })}
          onScroll={onScroll}
          scrollEventThrottle={16}
          renderItem={({ item: slideIndex }) => {
            const { key } = INTRO_SLIDES[slideIndex];
            return (
              <IntroSlide
                id={key}
                photo={PHOTOS[key]}
                title={t(`auth.welcome.${key}.title`)}
                body={t(`auth.welcome.${key}.body`)}
                width={width}
                height={height}
                direction={direction}
                bottomReserve={chromeHeight}
              />
            );
          }}
        />
      </View>

      {/* Keeps the status bar and the top controls legible on a bright photo. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, start: 0, end: 0 }}>
        <ScrimFade
          id="welcomeTopScrim"
          height={insets.top + INTRO_SCRIM.topHeight}
          from={INTRO_SCRIM.topOpacity}
          to={0}
        />
      </View>

      <View
        pointerEvents="box-none"
        style={{
          position: 'absolute',
          top: insets.top + space[1],
          start: space[4],
          end: space[4],
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <LanguageButton />
        {/* On the last slide Get started says the same, right under the thumb. */}
        {last ? null : (
          <SkipButton
            label={t('auth.welcome.skip')}
            a11yLabel={t('auth.welcome.skipA11y')}
            onPress={() => leave(AUTH_ROUTES.SignUp)}
          />
        )}
      </View>

      <View
        pointerEvents="box-none"
        onLayout={(event) => setChromeHeight(event.nativeEvent.layout.height)}
        style={{
          position: 'absolute',
          start: 0,
          end: 0,
          bottom: 0,
          paddingHorizontal: space[6],
          paddingBottom: insets.bottom + space[4],
        }}
      >
        {/* The dots: a tap pages on; for a screen reader one adjustable
            control ("Welcome slides, slide 2 of 3"), swiped up or down to
            move between the slides. */}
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
            justifyContent: 'center',
          }}
        >
          <Dots count={COUNT} active={index} />
        </Pressable>
        <Stack gap={3}>
          <Button
            label={last ? t('auth.welcome.getStarted') : t('common.continue')}
            size="lg"
            fullWidth
            onPress={last ? () => leave(AUTH_ROUTES.SignUp) : goNext}
          />
          <Button
            label={t('auth.signIn.cta')}
            variant="secondary"
            size="lg"
            fullWidth
            onPress={() => leave(AUTH_ROUTES.SignIn)}
          />
        </Stack>
      </View>
    </View>
  );
}

// White label on a scrim pill: the "pills over a camera frame" token, which
// holds 4.5:1 even on a white photo (intro-scrim.test.ts).
function SkipButton({ label, a11yLabel, onPress }: { label: string; a11yLabel: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={a11yLabel}
      style={{ minHeight: MIN_TOUCH_TARGET, minWidth: MIN_TOUCH_TARGET, justifyContent: 'center' }}
    >
      {({ pressed }) => (
        <View
          style={{
            minHeight: size.controlSm,
            justifyContent: 'center',
            paddingHorizontal: space[4],
            borderRadius: radius.pill,
            backgroundColor: pressed ? color.slateInk : color.scrim.overlay,
          }}
        >
          <Text variant="label" compact maxFontSizeMultiplier={1.6} style={{ color: color.onMedia.primary }}>
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

// The row follows the layout direction, so dot 1 sits on the reading-start
// side in both languages. The current page is a white pill, the others faint
// dots: shape as well as tone.
function Dots({ count, active }: { count: number; active: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{
            width: i === active ? DOT_ACTIVE_WIDTH : DOT,
            height: DOT,
            borderRadius: DOT / 2,
            backgroundColor: i === active ? color.onMedia.primary : color.onMedia.faint,
          }}
        />
      ))}
    </View>
  );
}
