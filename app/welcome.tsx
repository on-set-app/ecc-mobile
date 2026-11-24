import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  Pressable,
  ScrollView,
  View,
  type ListViewToken,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

import { LanguageButton } from '@/src/components/FunnelHeader';
import { Text } from '@/src/design/components';
import {
  PageIllustration,
  usePageIllustrationSize,
  type PageIllustrationKind,
} from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { useIsRtl } from '@/src/i18n/layout-direction-context';
import { Roles } from '@/src/shared/enums';
import { patchFunnel } from '@/src/store/funnel';
import { setPrelaunchRole } from '@/src/store/prelaunchRole';

// =============================================================================
// Welcome & account type (A-02) — the single pre-auth entry screen.
// -----------------------------------------------------------------------------
// ON-SET 2 (pilot A-02): wordmark + language button, a swipeable value
// carousel with page dots, then "I am here as" with two account cards that
// go straight on (talent → /funnel/cats, producer/agent → /auth/signup) —
// the card IS the choice, so there is no separate select-then-confirm
// button. "I already have an account" closes the screen.
// There is no Kid card: ON-SET has no minor roles (decision 2026-11-02).
// Selections persist via patchFunnel (AsyncStorage) for the rest of the
// funnel. The language button switches in place (no reload).
// =============================================================================

// Between takes art, one per promise (decision 11): verified producers →
// papers with a seal, your profile → a comp card, self-tapes → a phone on a
// tripod. Props only, never a person.
const SLIDES: { key: 'slide1' | 'slide2' | 'slide3'; visual: PageIllustrationKind }[] = [
  { key: 'slide1', visual: 'production-papers' },
  { key: 'slide2', visual: 'comp-card' },
  { key: 'slide3', visual: 'self-tape' },
];

type AccountChoice = 'adult' | 'agent';

const { width: SCREEN_W } = Dimensions.get('window');
/** The carousel is the screen's hero, so its art is larger than a page's. */
const ART_SIZE = 168;
/** Neighbouring slides' art while it is swiped out of view. */
const ART_SCALE_AWAY = 0.92;
const ART_OPACITY_AWAY = 0.15;
const CARD_MIN_HEIGHT = 76;
const GLYPH_SIZE = 40;

export default function WelcomeScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);
  const progress = useSharedValue(0);
  const [busy, setBusy] = useState<AccountChoice | null>(null);

  const isRtl = useIsRtl();

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const raw = e.nativeEvent.contentOffset.x / SCREEN_W;
    progress.value = Math.max(0, Math.min(SLIDES.length - 1, raw));
  };

  // FlatList requires onViewableItemsChanged/viewabilityConfig to keep the
  // SAME identity across renders (invariant violation otherwise — first
  // re-render after any state change crashes the screen).
  // Lazy state, not refs: same stable identity, readable during render.
  const [onViewableItemsChanged] = useState(
    () =>
      ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
        const first = viewableItems[0];
        if (first && typeof first.index === 'number') setIndex(first.index);
      },
  );
  const [viewabilityConfig] = useState(() => ({ itemVisiblePercentThreshold: 60 }));

  // The page dots double as the "next slide" control for anyone who cannot
  // swipe (switch control, a mouse on web). On the last slide they read
  // "From the start" so the loop back is not a surprise.
  const isLastSlide = index === SLIDES.length - 1;
  const nextLabel = isLastSlide ? t('welcome.slideRestart') : t('welcome.slideNext');
  const goNext = () => {
    const next = (index + 1) % SLIDES.length;
    listRef.current?.scrollToIndex({ index: next, animated: true });
  };

  const choose = async (choice: AccountChoice) => {
    if (busy) return;
    setBusy(choice);
    try {
      if (choice === 'adult') {
        await patchFunnel({ acct: 'adult' });
        await setPrelaunchRole(Roles.TALENT);
        router.push('/funnel/cats' as never);
      } else {
        await patchFunnel({ acct: 'agent' });
        await setPrelaunchRole(Roles.PRODUCER);
        router.push('/auth/signup' as never);
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: space[4],
            minHeight: MIN_TOUCH_TARGET,
          }}
        >
          <Wordmark />
          <LanguageButton />
        </View>

        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingBottom: space[6] }}
          showsVerticalScrollIndicator={false}
        >
          <View style={{ height: space[6] }} />

          <FlatList
            ref={listRef}
            data={SLIDES}
            horizontal
            pagingEnabled
            bounces={false}
            inverted={isRtl}
            showsHorizontalScrollIndicator={false}
            keyExtractor={(item) => item.key}
            // Fixed-width slides: lets scrollToIndex target any slide (the
            // dots can jump 2 → 0) without measurement failures.
            getItemLayout={(_, i) => ({ length: SCREEN_W, offset: SCREEN_W * i, index: i })}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={viewabilityConfig}
            renderItem={({ item, index: i }) => (
              <Slide slideKey={item.key} visual={item.visual} progress={progress} slideIndex={i} />
            )}
          />

          <Pressable
            onPress={goNext}
            accessibilityRole="button"
            accessibilityLabel={nextLabel}
            style={{
              alignSelf: 'center',
              minHeight: MIN_TOUCH_TARGET,
              minWidth: MIN_TOUCH_TARGET * 2,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Dots count={SLIDES.length} progress={progress} />
          </Pressable>

          <View style={{ flex: 1, minHeight: space[4] }} />

          <View style={{ paddingHorizontal: space[4], gap: space[3] }}>
            <Text variant="title3" accessibilityRole="header">
              {t('welcome.pick')}
            </Text>
            <AccountCard
              kind="talent"
              title={t('welcome.adult.title')}
              sub={t('welcome.adult.sub')}
              busy={busy === 'adult'}
              onPress={() => void choose('adult')}
            />
            <AccountCard
              kind="producer"
              title={t('welcome.agent.title')}
              sub={t('welcome.agent.sub')}
              busy={busy === 'agent'}
              onPress={() => void choose('agent')}
            />
          </View>

          <Pressable
            onPress={() => router.push('/auth/login' as never)}
            accessibilityRole="button"
            style={{
              alignSelf: 'center',
              minHeight: MIN_TOUCH_TARGET,
              justifyContent: 'center',
              paddingHorizontal: space[4],
              marginTop: space[3],
            }}
          >
            {({ pressed }) => (
              <Text variant="label" tone={pressed ? 'secondary' : 'primary'}>
                {t('welcome.haveAccount')}
              </Text>
            )}
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

// -----------------------------------------------------------------------------
// Wordmark — "ON-SET", always LTR, the hyphen drawn as an amber bar (a fill,
// never amber text).
// -----------------------------------------------------------------------------
function Wordmark() {
  const theme = useTheme();
  return (
    <View
      accessible
      accessibilityRole="header"
      accessibilityLabel="ON-SET"
      style={{ direction: 'ltr', flexDirection: 'row', alignItems: 'center', gap: 3 }}
    >
      <Text variant="title3" weight="700" style={{ letterSpacing: 1.5, writingDirection: 'ltr' }}>
        ON
      </Text>
      <View style={{ width: 9, height: 3, borderRadius: 1, backgroundColor: theme.accent }} />
      <Text variant="title3" weight="700" style={{ letterSpacing: 1.5, writingDirection: 'ltr' }}>
        SET
      </Text>
    </View>
  );
}

function Slide({
  slideKey,
  visual,
  progress,
  slideIndex,
}: {
  slideKey: string;
  visual: PageIllustrationKind;
  progress: SharedValue<number>;
  slideIndex: number;
}) {
  const { t } = useTranslation();
  // Null when the art steps aside (large text, short windows): the slide then
  // drops its wrapper too, so no empty gap is left above the title.
  const artSize = usePageIllustrationSize(ART_SIZE);

  const textStyle = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - slideIndex);
    return { opacity: interpolate(distance, [0, 1], [1, 0.1], Extrapolation.CLAMP) };
  });

  // The swipe-driven settle the carousel always had: the slide in view is at
  // full size, its neighbours shrink and fade. Not an entrance animation.
  const artStyle = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - slideIndex);
    return {
      transform: [{ scale: interpolate(distance, [0, 1], [1, ART_SCALE_AWAY], Extrapolation.CLAMP) }],
      opacity: interpolate(distance, [0, 1], [1, ART_OPACITY_AWAY], Extrapolation.CLAMP),
    };
  });

  return (
    <View
      style={{
        width: SCREEN_W,
        paddingHorizontal: space[6],
        alignItems: 'center',
        gap: space[4],
      }}
    >
      {artSize === null ? null : (
        <Animated.View style={[{ width: artSize, height: artSize }, artStyle]}>
          <PageIllustration kind={visual} size={ART_SIZE} align="center" />
        </Animated.View>
      )}
      <Animated.View style={[{ alignItems: 'center', gap: space[1] }, textStyle]}>
        <Text variant="title2" align="center">
          {t(`welcome.${slideKey}.title`)}
        </Text>
        <Text
          variant="callout"
          tone="secondary"
          align="center"
          numberOfLines={3}
          style={{ maxWidth: 320 }}
        >
          {t(`welcome.${slideKey}.body`)}
        </Text>
      </Animated.View>
    </View>
  );
}

// The row follows the layout direction, so dot 1 sits on the reading-start
// side in both languages, like slide 1.
function Dots({ count, progress }: { count: number; progress: SharedValue<number> }) {
  return (
    <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
      {Array.from({ length: count }).map((_, i) => (
        <Dot key={i} progress={progress} dotIndex={i} />
      ))}
    </View>
  );
}

// The current page is an ink pill (ink does the selecting); the others are
// faint ink dots.
function Dot({ progress, dotIndex }: { progress: SharedValue<number>; dotIndex: number }) {
  const theme = useTheme();
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - dotIndex);
    return {
      width: withTiming(interpolate(distance, [0, 1], [18, 6], Extrapolation.CLAMP), {
        duration: 160,
      }),
      opacity: interpolate(distance, [0, 1], [1, 0.3], Extrapolation.CLAMP),
    };
  });
  return (
    <Animated.View
      style={[{ height: 6, borderRadius: 3, backgroundColor: theme.text.primary }, style]}
    />
  );
}

// -----------------------------------------------------------------------------
// AccountCard — a card tapped as a whole: glyph, title, one line, chevron.
// -----------------------------------------------------------------------------
function AccountCard({
  kind,
  title,
  sub,
  busy,
  onPress,
}: {
  kind: 'talent' | 'producer';
  title: string;
  sub: string;
  busy: boolean;
  onPress: () => void;
}) {
  const { i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const rtl = i18n.language !== 'en';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${sub}`}
      accessibilityState={{ busy }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: space[3],
        minHeight: CARD_MIN_HEIGHT,
        paddingVertical: space[3],
        paddingHorizontal: space[4],
        borderRadius: radius.lg,
        backgroundColor: pressed ? theme.pressedFill : theme.surface,
      })}
    >
      <View
        style={{
          width: GLYPH_SIZE,
          height: GLYPH_SIZE,
          borderRadius: GLYPH_SIZE / 2,
          backgroundColor: theme.chip,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {kind === 'talent' ? (
          <PersonGlyph color={theme.text.primary} />
        ) : (
          <FilmGlyph color={theme.text.primary} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="subhead" tone="secondary">
          {sub}
        </Text>
      </View>
      {busy ? (
        <ActivityIndicator color={theme.text.secondary} />
      ) : (
        <View style={rtl ? { transform: [{ scaleX: -1 }] } : undefined}>
          <Svg width={8} height={14} viewBox="0 0 8 14">
            <Path
              d="M1 1l6 6-6 6"
              stroke={theme.text.tertiary}
              strokeWidth={2}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
      )}
    </Pressable>
  );
}

function PersonGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={8} r={4} stroke={color} strokeWidth={1.8} />
      <Path
        d="M4.5 20c.8-3.6 3.8-6 7.5-6s6.7 2.4 7.5 6"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function FilmGlyph({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
      <Rect x={3.5} y={4} width={17} height={16} rx={2.5} stroke={color} strokeWidth={1.8} />
      <Path
        d="M8 4v16M16 4v16M3.5 9H8M3.5 15H8M16 9h4.5M16 15h4.5"
        stroke={color}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
  );
}
