import { type ImageSource } from 'expo-image';
import { Redirect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useRef, useState } from 'react';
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
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { LanguageButton } from '@/src/components/FunnelHeader';
import { Button, Text } from '@/src/design/components';
import { INTRO_SCRIM } from '@/src/design/intro-scrim';
import { MIN_TOUCH_TARGET, color, radius, size, space } from '@/src/design/tokens';
import { LAYOUT_DIRECTIONS } from '@/src/i18n/direction';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { markIntroSeen } from '@/src/lib/intro';
import { INTRO_NEXT_ROUTE } from '@/src/lib/intro-gate';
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
// Intro photo screens (round 4, E1) — /intro.
// -----------------------------------------------------------------------------
// Three full-bleed photos, each with a live amber headline, shown to a
// signed-out user on the first launch, until Skip or Get Started
// (src/lib/intro.ts; the decision is src/lib/intro-gate.ts).
//
// Paging: a plain paged list, no parallax and no auto-advance, so there is
// nothing for Reduce Motion to switch off except the animated scroll of the
// "next" control. The list is always laid out left to right and the slides
// are handed to it in visual order (src/lib/intro-slides.ts): in Arabic
// slide 1 is the rightmost page and swiping right brings the next one.
// Switching language re-keys the list so it reopens on the same slide.
//
// Chrome over the photos: the language button (start) and Skip (end) under
// the status bar; the page dots and, on the last slide, Get Started above the
// home indicator. The dots are also the "next" control for anyone who cannot
// swipe (Switch Control, a mouse on web).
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

// A signed-in user who lands here by deep link goes to the root gate. The
// guard sits outside the screen body so the body's hooks run for a
// signed-out visitor only.
export default function IntroRoute() {
  const access = useSignedOutScreenGuard();
  if (access.kind === 'wait') return <View style={{ flex: 1, backgroundColor: color.slateInk }} />;
  if (access.kind === 'redirect') return <Redirect href={access.href as never} />;
  return <IntroScreen />;
}

function IntroScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const direction = useLayoutDirection();
  const reduceMotion = useReducedMotion();

  const [frame, setFrame] = useState({ width: window.width, height: window.height });
  const [index, setIndex] = useState(0);
  // Dots (48) + Get Started (52) + the gaps, until the real height is measured.
  const [chromeHeight, setChromeHeight] = useState(
    MIN_TOUCH_TARGET + size.controlLg + space[4] + insets.bottom,
  );
  const listRef = useRef<FlatList<number>>(null);
  const leaving = useRef(false);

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

  const goNext = () => {
    const next = nextIntroSlideIndex(index, COUNT);
    listRef.current?.scrollToOffset({
      offset: introPageOffset(next, COUNT, direction, width),
      animated: !reduceMotion,
    });
    // An animated scroll reports its own progress (onScroll); a jump is final.
    if (reduceMotion) setIndex(next);
  };

  // Skip and Get Started: the intro is done on this device.
  const finish = () => {
    if (leaving.current) return;
    leaving.current = true;
    void markIntroSeen();
    router.replace(INTRO_NEXT_ROUTE as never);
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
                title={t(`intro.${key}.title`)}
                body={t(`intro.${key}.body`)}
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
          id="introTopScrim"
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
        <SkipButton label={t('intro.skip')} a11yLabel={t('intro.skipA11y')} onPress={finish} />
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
        <Pressable
          onPress={goNext}
          disabled={last}
          accessibilityRole="button"
          accessibilityLabel={t('intro.next')}
          accessibilityValue={{ text: t('intro.pageOf', { current: index + 1, total: COUNT }) }}
          accessibilityState={{ disabled: last }}
          style={{
            alignSelf: 'flex-start',
            minHeight: MIN_TOUCH_TARGET,
            minWidth: MIN_TOUCH_TARGET * 2,
            justifyContent: 'center',
          }}
        >
          <Dots count={COUNT} active={index} />
        </Pressable>
        {/* The slot is always reserved so the dots never jump on the last slide. */}
        <View
          pointerEvents="box-none"
          style={{ minHeight: size.controlLg, justifyContent: 'center' }}
        >
          {last ? (
            <Button label={t('intro.getStarted')} size="lg" fullWidth onPress={finish} />
          ) : null}
        </View>
      </View>
    </View>
  );
}

// White label on a scrim pill: the "pills over a camera frame" token, which
// holds 4.5:1 even on a white photo (intro-scrim.test.ts).
function SkipButton({
  label,
  a11yLabel,
  onPress,
}: {
  label: string;
  a11yLabel: string;
  onPress: () => void;
}) {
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
          <Text
            variant="label"
            compact
            maxFontSizeMultiplier={1.6}
            style={{ color: color.onMedia.primary }}
          >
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
