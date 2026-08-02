import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dimensions, Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Stack, Text } from '@/src/design/components';
import { RoleSplashArt } from '@/src/design/illustrations/RoleSplashArt';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { Roles } from '@/src/shared/enums';
import { setPrelaunchRole, type PrelaunchRole } from '@/src/store/prelaunchRole';

const { width: SCREEN_W } = Dimensions.get('window');

export default function RoleSplashScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const [pending, setPending] = useState<PrelaunchRole | null>(null);

  const onPick = async (role: PrelaunchRole) => {
    if (pending) return;
    setPending(role);
    await setPrelaunchRole(role);
    router.push('/auth/phone');
  };

  // Compact horizontal cards — art ~30% of screen width, capped at 132pt.
  // The illustration is still hero-weight at this scale (clapperboard /
  // spotlight detail survives) but no longer dominates the screen, so the
  // sign-in link sits comfortably above the fold on iPhone SE.
  const artSize = Math.min(SCREEN_W * 0.30, 132);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <View
        style={{
          flex: 1,
          paddingHorizontal: space[5],
          paddingTop: space[6],
          paddingBottom: space[6],
        }}
      >
        {/* Hero — display (was displayLg). Single confident line, no subtitle.
            Less weight here gives the cards more room to breathe. */}
        <Text variant="display" tone="primary">
          {t('roleSplash.hero')}
        </Text>

        <View style={{ height: space[6] }} />

        {/* Two cards, tap-to-advance. Each card IS the CTA — no per-card
            "Continue →" text, no eyebrow label. */}
        <Stack gap={3}>
          <RoleCard
            title={t('roleSplash.talent.title')}
            subtitle={t('roleSplash.talent.subtitle')}
            artKind="talent"
            artSize={artSize}
            loading={pending === Roles.TALENT}
            disabled={pending !== null}
            onPress={() => onPick(Roles.TALENT)}
          />
          <RoleCard
            title={t('roleSplash.producer.title')}
            subtitle={t('roleSplash.producer.subtitle')}
            artKind="producer"
            artSize={artSize}
            loading={pending === Roles.PRODUCER}
            disabled={pending !== null}
            onPress={() => onPick(Roles.PRODUCER)}
          />
        </Stack>

        <View style={{ flex: 1 }} />

        {/* Quiet text link, not a card. Doesn't compete with the two cards above. */}
        <Pressable
          onPress={() => router.push('/auth/phone')}
          hitSlop={12}
          style={{ alignSelf: 'center', paddingVertical: space[3] }}
        >
          <Text variant="label" tone="tertiary">
            {t('roleSplash.signIn')}
          </Text>
        </Pressable>
      </View>
      </SafeAreaView>
    </View>
  );
}

function RoleCard({
  title,
  subtitle,
  artKind,
  artSize,
  loading,
  disabled,
  onPress,
}: {
  title: string;
  subtitle: string;
  artKind: 'talent' | 'producer';
  artSize: number;
  loading: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const pressed = useSharedValue(0);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.015 }],
    opacity: disabled && !loading ? 0.55 : 1,
  }));

  return (
    <Animated.View style={style}>
      <View
        style={{
          backgroundColor: theme.surface,
          borderRadius: radius.xl,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.border,
          overflow: 'hidden',
        }}
      >
        <Pressable
          accessibilityRole="button"
          disabled={disabled}
          onPress={onPress}
          onPressIn={() => {
            pressed.value = withTiming(1, { duration: 80 });
          }}
          onPressOut={() => {
            pressed.value = withTiming(0, { duration: 140 });
          }}
          style={{
            paddingHorizontal: space[4],
            paddingVertical: space[4],
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <RoleSplashArt kind={artKind} size={artSize} />
          <View style={{ flex: 1 }}>
            <Text variant="h2" tone="primary">
              {loading ? '…' : title}
            </Text>
            <View style={{ height: space[1] }} />
            <Text variant="bodySm" tone="secondary">
              {subtitle}
            </Text>
          </View>
        </Pressable>
      </View>
    </Animated.View>
  );
}
