import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dimensions, Pressable, SafeAreaView, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { GlassBackdrop, GlassSurface, Stack, Text } from '@/src/design/components';
import { RoleSplashArt } from '@/src/design/illustrations/RoleSplashArt';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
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

  const artSize = Math.min(SCREEN_W * 0.42, 180);

  return (
    <GlassBackdrop>
      <SafeAreaView style={{ flex: 1 }}>
        <View
          style={{
            flex: 1,
            paddingHorizontal: space[5],
            paddingTop: space[6],
            paddingBottom: space[8],
          }}
        >
          <Stack gap={2}>
            <Text variant="h1" tone="primary" weight="600">
              {t('roleSplash.hero')}
            </Text>
          </Stack>

          <View style={{ height: space[8] }} />

          <Stack gap={4}>
            <RoleSplashCard
              eyebrow={t('roleSplash.eyebrow.talent')}
              title={t('roleSplash.talent.title')}
              subtitle={t('roleSplash.talent.subtitle')}
              cta={t('roleSplash.talent.cta')}
              artKind="talent"
              artSize={artSize}
              loading={pending === Roles.TALENT}
              disabled={pending !== null}
              onPress={() => onPick(Roles.TALENT)}
            />
            <RoleSplashCard
              eyebrow={t('roleSplash.eyebrow.producer')}
              title={t('roleSplash.producer.title')}
              subtitle={t('roleSplash.producer.subtitle')}
              cta={t('roleSplash.producer.cta')}
              artKind="producer"
              artSize={artSize}
              loading={pending === Roles.PRODUCER}
              disabled={pending !== null}
              onPress={() => onPick(Roles.PRODUCER)}
            />
          </Stack>

          <View style={{ flex: 1 }} />

          <Pressable
            onPress={() => router.push('/auth/phone')}
            hitSlop={12}
            style={{ alignSelf: 'center' }}
          >
            <Text variant="label" tone="secondary">
              {t('roleSplash.signIn')}
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </GlassBackdrop>
  );
}

function RoleSplashCard({
  eyebrow,
  title,
  subtitle,
  cta,
  artKind,
  artSize,
  loading,
  disabled,
  onPress,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  cta: string;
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
      <GlassSurface radiusKey="xl" intensity="md" tintStrength="medium" sheen bordered>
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
            padding: space[5],
            flexDirection: 'row',
            alignItems: 'center',
            gap: space[4],
          }}
        >
          <RoleSplashArt kind={artKind} size={artSize} />
          <View style={{ flex: 1 }}>
            <Text
              variant="caption"
              tone="accent"
              weight="600"
              style={{ textTransform: 'uppercase', letterSpacing: 1.2 }}
            >
              {eyebrow}
            </Text>
            <View style={{ height: space[1] }} />
            <Text variant="h2" tone="primary" weight="600">
              {title}
            </Text>
            <View style={{ height: space[1] }} />
            <Text variant="bodySm" tone="secondary">
              {subtitle}
            </Text>
            <View style={{ height: space[3] }} />
            <Text variant="label" tone="accent" weight="600">
              {loading ? '…' : cta} →
            </Text>
          </View>
        </Pressable>
      </GlassSurface>
    </Animated.View>
  );
}
