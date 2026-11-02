import { useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dimensions,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ListViewToken,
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

import FunnelHeader from '@/src/components/FunnelHeader';
import { Button, Stack, Tag, Text, useToast } from '@/src/design/components';
import {
  OnboardingArt,
  type OnboardingArtKind,
} from '@/src/design/illustrations/OnboardingArt';
import { useTheme, type Theme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { Roles } from '@/src/shared/enums';
import { patchFunnel } from '@/src/store/funnel';
import { setPrelaunchRole } from '@/src/store/prelaunchRole';
import { isLayoutRtl } from '@/src/i18n';

// =============================================================================
// Welcome — single pre-auth entry screen (ON-SET Phase 3).
// -----------------------------------------------------------------------------
// Replaces onboarding.tsx (3-screen carousel) + role-splash.tsx (role fork):
//   1. ON-SET wordmark (always LTR, violet hyphen)
//   2. 3-slide value carousel (dots + circular cycling next-arrow)
//   3. "I am here as" account-type cards — Adult (default) / Kid (coming
//      soon, toast-gated: tapping NEVER routes or changes the selection —
//      the kid funnel is unreachable until the Phase 10 guardian flow) /
//      Agent
//   4. CTA forks the funnel: adult → /funnel/cats, agent → /auth/signup
// Selections persist via patchFunnel (AsyncStorage) so the language pill's
// RTL bundle reload cannot lose them.
// =============================================================================

const SLIDES: Array<{ key: 'slide1' | 'slide2' | 'slide3'; visual: OnboardingArtKind }> = [
  { key: 'slide1', visual: 'verified' },
  { key: 'slide2', visual: 'spotlight' },
  { key: 'slide3', visual: 'match' },
];

type AccountChoice = 'adult' | 'agent';

const { width: SCREEN_W } = Dimensions.get('window');
const ART_SIZE = 96;

export default function WelcomeScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const toast = useToast();

  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);
  const progress = useSharedValue(0);
  const [selected, setSelected] = useState<AccountChoice>('adult');
  const [busy, setBusy] = useState(false);

  const isRtl = i18n.language !== 'en';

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

  // Circular next button: cycles 0 → 1 → 2 → 0. On the last slide it reads
  // "From the start" so the loop back is not a surprise.
  const isLastSlide = index === SLIDES.length - 1;
  const nextLabel = isLastSlide ? t('welcome.slideRestart') : t('welcome.slideNext');
  const goNext = () => {
    const next = (index + 1) % SLIDES.length;
    listRef.current?.scrollToIndex({ index: next, animated: true });
  };

  const onKidPress = () => {
    // Kid accounts are Phase 10 (guardian flow). Visually present, hard-gated:
    // no navigation, no selection change — just the "coming soon" toast.
    toast.showInfo(t('welcome.kid.soon'), { id: 'kid-soon' });
  };

  const onCreate = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (selected === 'adult') {
        await patchFunnel({ acct: 'adult' });
        await setPrelaunchRole(Roles.TALENT);
        router.push('/funnel/cats' as never);
      } else {
        await patchFunnel({ acct: 'agent' });
        await setPrelaunchRole(Roles.PRODUCER);
        router.push('/auth/signup' as never);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <FunnelHeader />
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, paddingBottom: space[8] }}
          showsVerticalScrollIndicator={false}
        >
          {/* Wordmark — brand is always LTR with the violet hyphen, in both
              locales (forced-LTR island per the redesign master plan). */}
          <View
            style={{
              direction: 'ltr',
              alignItems: 'flex-start',
              paddingHorizontal: space[5],
              paddingTop: space[4],
            }}
          >
            <Text
              variant="displayLg"
              weight="700"
              style={{ letterSpacing: 2, writingDirection: 'ltr' }}
            >
              ON
              <Text variant="displayLg" weight="700" tone="accent">
                -
              </Text>
              SET
            </Text>
          </View>

          <View style={{ height: space[4] }} />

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
            // cycling arrow can jump 2 → 0) without measurement failures.
            getItemLayout={(_, i) => ({ length: SCREEN_W, offset: SCREEN_W * i, index: i })}
            onScroll={onScroll}
            scrollEventThrottle={16}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={viewabilityConfig}
            renderItem={({ item, index: i }) => (
              <Slide slideKey={item.key} visual={item.visual} progress={progress} slideIndex={i} />
            )}
          />

          <View
            style={{
              flexDirection: isRtl && !isLayoutRtl() ? 'row-reverse' : 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingHorizontal: space[5],
              paddingTop: space[3],
            }}
          >
            <Dots count={SLIDES.length} progress={progress} isRtl={isRtl} />
            <Pressable
              onPress={goNext}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={nextLabel}
              style={{
                minWidth: 46,
                height: 46,
                paddingHorizontal: space[4],
                borderRadius: radius.pill,
                backgroundColor: theme.accent,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text variant="label" weight="600" style={{ color: theme.accentContrast }}>
                {nextLabel}
              </Text>
            </Pressable>
          </View>

          <View style={{ height: space[6] }} />

          <View style={{ paddingHorizontal: space[5] }}>
            <Text
              variant="label"
              tone="secondary"
              weight="600"
              style={{ textTransform: 'uppercase', letterSpacing: 1.2 }}
            >
              {t('welcome.pick')}
            </Text>

            <View style={{ height: space[3] }} />

            <Stack gap={3}>
              <AccountCard
                title={t('welcome.adult.title')}
                sub={t('welcome.adult.sub')}
                selected={selected === 'adult'}
                onPress={() => setSelected('adult')}
                theme={theme}
              />
              <AccountCard
                title={t('welcome.kid.title')}
                sub={t('welcome.kid.sub')}
                selected={false}
                muted
                onPress={onKidPress}
                theme={theme}
                extras={
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: space[2],
                      marginTop: space[2],
                    }}
                  >
                    <Tag label={t('welcome.kid.pill')} tone="neutral" />
                    <Tag label={t('welcome.kid.soon')} tone="accent" />
                  </View>
                }
              />
              <AccountCard
                title={t('welcome.agent.title')}
                sub={t('welcome.agent.sub')}
                selected={selected === 'agent'}
                onPress={() => setSelected('agent')}
                theme={theme}
              />
            </Stack>
          </View>

          <View style={{ height: space[6] }} />

          <View style={{ paddingHorizontal: space[5], gap: space[4] }}>
            <Button
              label={t('welcome.cta')}
              variant="primary"
              size="lg"
              fullWidth
              loading={busy}
              onPress={onCreate}
            />
            <Pressable
              onPress={() => router.push('/auth/login' as never)}
              hitSlop={8}
              style={{ alignSelf: 'center' }}
            >
              <Text variant="label" tone="secondary">
                {t('welcome.haveAccount')}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </SafeAreaView>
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
  visual: OnboardingArtKind;
  progress: SharedValue<number>;
  slideIndex: number;
}) {
  const { t } = useTranslation();

  const textStyle = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - slideIndex);
    return { opacity: interpolate(distance, [0, 1], [1, 0.1], Extrapolation.CLAMP) };
  });

  return (
    <View
      style={{
        width: SCREEN_W,
        paddingHorizontal: space[5],
        alignItems: 'center',
      }}
    >
      <OnboardingArt kind={visual} progress={progress} slideIndex={slideIndex} size={ART_SIZE} />
      <Animated.View style={[{ alignItems: 'center', paddingTop: space[2] }, textStyle]}>
        <Text variant="h2" tone="primary" weight="600" align="center">
          {t(`welcome.${slideKey}.title`)}
        </Text>
        <Text
          variant="bodySm"
          tone="secondary"
          align="center"
          numberOfLines={3}
          style={{ marginTop: space[1], maxWidth: 320 }}
        >
          {t(`welcome.${slideKey}.body`)}
        </Text>
      </Animated.View>
    </View>
  );
}

function Dots({
  count,
  progress,
  isRtl,
}: {
  count: number;
  progress: SharedValue<number>;
  isRtl: boolean;
}) {
  return (
    <View
      style={{
        flexDirection: isRtl && !isLayoutRtl() ? 'row-reverse' : 'row',
        gap: space[2],
        alignItems: 'center',
      }}
    >
      {Array.from({ length: count }).map((_, i) => (
        <Dot key={i} progress={progress} dotIndex={i} />
      ))}
    </View>
  );
}

// Active dot stretches into a violet pill (22pt), inactive shrink to 6pt dots.
function Dot({ progress, dotIndex }: { progress: SharedValue<number>; dotIndex: number }) {
  const theme = useTheme();
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - dotIndex);
    return {
      width: withTiming(interpolate(distance, [0, 1], [22, 6], Extrapolation.CLAMP), {
        duration: 160,
      }),
      opacity: interpolate(distance, [0, 1], [1, 0.35], Extrapolation.CLAMP),
    };
  });
  return (
    <Animated.View
      style={[{ height: 6, borderRadius: 3, backgroundColor: theme.accent }, style]}
    />
  );
}

function AccountCard({
  title,
  sub,
  selected,
  muted,
  onPress,
  theme,
  extras,
}: {
  title: string;
  sub: string;
  selected: boolean;
  muted?: boolean;
  onPress: () => void;
  theme: Theme;
  extras?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected, disabled: muted }}
      style={{
        backgroundColor: theme.surface,
        borderRadius: radius.lg,
        borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
        borderColor: selected ? theme.accent : theme.border,
        padding: space[4],
        flexDirection: 'row',
        gap: space[3],
      }}
    >
      {/* Radio dot — state swap, not opacity (ON-SET flat-surface rule). */}
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: 2,
          borderColor: selected ? theme.accent : theme.border,
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 2,
        }}
      >
        {selected ? (
          <View
            style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: theme.accent }}
          />
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="h3" tone={muted ? 'secondary' : 'primary'} weight="600">
          {title}
        </Text>
        <Text variant="bodySm" tone={muted ? 'tertiary' : 'secondary'} style={{ marginTop: 2 }}>
          {sub}
        </Text>
        {extras}
      </View>
    </Pressable>
  );
}
