import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Dimensions,
  FlatList,
  I18nManager,
  Pressable,
  SafeAreaView,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ViewToken,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';

import { Button, Stack, Text } from '@/src/design/components';
import {
  OnboardingArt,
  type OnboardingArtKind,
} from '@/src/design/illustrations/OnboardingArt';
import { space } from '@/src/design/tokens';
import { useTheme } from '@/src/design/theme';
import { applyRtlForLocale, type AppLocale } from '@/src/i18n';
import { markOnboarded } from '@/src/store/session';

const STEPS: Array<{ key: string; visual: OnboardingArtKind }> = [
  { key: 'step1', visual: 'spotlight' },
  { key: 'step2', visual: 'match' },
  { key: 'step3', visual: 'verified' },
];

const { width: SCREEN_W } = Dimensions.get('window');

export default function OnboardingScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);
  const progress = useSharedValue(0);

  const isRtl = i18n.language !== 'en';

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const raw = e.nativeEvent.contentOffset.x / SCREEN_W;
    progress.value = Math.max(0, Math.min(STEPS.length - 1, raw));
  };

  const onViewable = ({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0];
    if (first && typeof first.index === 'number') setIndex(first.index);
  };

  const toggleLocale = () => {
    const next: AppLocale = i18n.language === 'en' ? 'ar' : 'en';
    i18n.changeLanguage(next);
    applyRtlForLocale(next);
  };

  const goToAuth = async () => {
    await markOnboarded();
    router.replace('/role-splash');
  };

  const goNext = () => {
    if (index < STEPS.length - 1) {
      listRef.current?.scrollToIndex({ index: index + 1, animated: true });
    } else {
      goToAuth();
    }
  };

  const bgTopColor =
    theme.scheme === 'dark' ? 'rgba(29,78,216,0.22)' : 'rgba(29,78,216,0.10)';
  const bgBottomColor =
    theme.scheme === 'dark' ? 'rgba(10,10,12,0)' : 'rgba(255,255,255,0)';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <LinearGradient
        colors={[bgTopColor, bgBottomColor]}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 420 }}
      />
      <SafeAreaView style={{ flex: 1 }}>
        <View
          style={{
            paddingHorizontal: space[5],
            paddingTop: space[2],
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <Pressable onPress={toggleLocale} hitSlop={12}>
            <Text variant="label" tone="secondary">
              {t('locale.toggle')}
            </Text>
          </Pressable>
          <Pressable onPress={goToAuth} hitSlop={12}>
            <Text variant="label" tone="secondary">
              {t('common.skip')}
            </Text>
          </Pressable>
        </View>

        <FlatList
          ref={listRef}
          data={STEPS}
          horizontal
          pagingEnabled
          bounces={false}
          inverted={isRtl}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.key}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          renderItem={({ item, index: i }) => (
            <Slide
              stepKey={item.key}
              visual={item.visual}
              progress={progress}
              slideIndex={i}
            />
          )}
        />

        <View style={{ paddingHorizontal: space[5], paddingBottom: space[8], gap: space[5] }}>
          <Dots count={STEPS.length} progress={progress} isRtl={isRtl} />
          <Button
            label={t('onboarding.cta')}
            variant="primary"
            size="lg"
            fullWidth
            onPress={goNext}
          />
          <Pressable onPress={goToAuth} hitSlop={8} style={{ alignSelf: 'center' }}>
            <Text variant="label" tone="secondary">
              {t('onboarding.signIn')}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Slide({
  stepKey,
  visual,
  progress,
  slideIndex,
}: {
  stepKey: string;
  visual: OnboardingArtKind;
  progress: SharedValue<number>;
  slideIndex: number;
}) {
  const { t } = useTranslation();

  const titleStyle = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - slideIndex);
    return {
      opacity: interpolate(distance, [0, 1], [1, 0.15]),
      transform: [{ translateY: interpolate(distance, [0, 1], [0, 24]) }],
    };
  });

  const bodyStyle = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - slideIndex);
    return {
      opacity: interpolate(distance, [0, 1], [1, 0]),
    };
  });

  const artSize = Math.min(SCREEN_W - space[5] * 2, 340);

  return (
    <View style={{ width: SCREEN_W, paddingHorizontal: space[5], justifyContent: 'space-between' }}>
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <OnboardingArt
          kind={visual}
          progress={progress}
          slideIndex={slideIndex}
          size={artSize}
        />
      </View>
      <Stack gap={3} style={{ paddingBottom: space[6] }}>
        <Text
          variant="label"
          tone="accent"
          weight="600"
          style={{ textTransform: 'uppercase', letterSpacing: 1.2 }}
        >
          {t(`onboarding.${stepKey}.eyebrow`)}
        </Text>
        <Animated.View style={titleStyle}>
          <Text variant="display" tone="primary" weight="600">
            {t(`onboarding.${stepKey}.title`)}
          </Text>
        </Animated.View>
        <Animated.View style={bodyStyle}>
          <Text variant="body" tone="secondary">
            {t(`onboarding.${stepKey}.body`)}
          </Text>
        </Animated.View>
      </Stack>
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
        flexDirection: isRtl && !I18nManager.isRTL ? 'row-reverse' : 'row',
        gap: space[2],
        justifyContent: 'center',
      }}
    >
      {Array.from({ length: count }).map((_, i) => (
        <Dot key={i} active progress={progress} dotIndex={i} />
      ))}
    </View>
  );
}

function Dot({
  progress,
  dotIndex,
}: {
  active: boolean;
  progress: SharedValue<number>;
  dotIndex: number;
}) {
  const theme = useTheme();
  const style = useAnimatedStyle(() => {
    const distance = Math.abs(progress.value - dotIndex);
    const width = interpolate(distance, [0, 1], [22, 6]);
    const opacity = interpolate(distance, [0, 1], [1, 0.35]);
    return {
      width: withTiming(width, { duration: 160 }),
      opacity,
    };
  });
  return (
    <Animated.View
      style={[
        {
          height: 6,
          borderRadius: 3,
          backgroundColor: theme.accent,
        },
        style,
      ]}
    />
  );
}
