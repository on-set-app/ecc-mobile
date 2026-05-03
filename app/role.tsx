import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { Button, GlassBackdrop, GlassSurface, Stack, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { setRole as setRoleApi } from '@/src/lib/auth-client';
import { Roles, type UserRole } from '@/src/shared/enums';
import { getPrelaunchRole } from '@/src/store/prelaunchRole';

type SelectableRole = typeof Roles.TALENT | typeof Roles.PRODUCER;

export default function RoleScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const [selected, setSelected] = useState<SelectableRole | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preSelectedFromSplash, setPreSelectedFromSplash] = useState(false);

  useEffect(() => {
    void (async () => {
      const saved = await getPrelaunchRole();
      if (saved === Roles.TALENT || saved === Roles.PRODUCER) {
        setSelected(saved);
        setPreSelectedFromSplash(true);
      }
    })();
  }, []);

  const onContinue = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await setRoleApi({ role: selected });
      if (selected === Roles.TALENT) {
        router.replace('/talent-onboarding');
      } else {
        router.replace('/producer-onboarding' as never);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('role.errors.generic'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <GlassBackdrop>
      <View style={{ flex: 1, paddingHorizontal: space[5], paddingTop: space[6] }}>
        <Stack gap={3}>
          <Text variant="h1" tone="primary">
            {preSelectedFromSplash ? t('roleSplash.confirm.title') : t('role.title')}
          </Text>
          <Text variant="body" tone="secondary">
            {preSelectedFromSplash ? t('roleSplash.confirm.subtitle') : t('role.subtitle')}
          </Text>
        </Stack>

        <View style={{ height: space[8] }} />

        <Stack gap={3}>
          <RoleCard
            role={Roles.TALENT}
            title={t('role.talent.title')}
            subtitle={t('role.talent.subtitle')}
            selected={selected === Roles.TALENT}
            onPress={() => setSelected(Roles.TALENT)}
            visual="circle"
          />
          <RoleCard
            role={Roles.PRODUCER}
            title={t('role.producer.title')}
            subtitle={t('role.producer.subtitle')}
            selected={selected === Roles.PRODUCER}
            onPress={() => setSelected(Roles.PRODUCER)}
            visual="grid"
          />
        </Stack>

        <View style={{ flex: 1 }} />

        {error ? (
          <Text variant="caption" tone="danger" align="center" style={{ marginBottom: space[3] }}>
            {error}
          </Text>
        ) : null}

        <Button
          label={t('common.continue')}
          variant="primary"
          size="lg"
          fullWidth
          disabled={!selected}
          loading={submitting}
          onPress={onContinue}
        />
      </View>
    </GlassBackdrop>
  );
}

function RoleCard({
  title,
  subtitle,
  selected,
  onPress,
  badge,
  disabled,
  visual,
}: {
  role: UserRole;
  title: string;
  subtitle: string;
  selected: boolean;
  onPress: () => void;
  badge?: string;
  disabled?: boolean;
  visual: 'circle' | 'grid';
}) {
  const theme = useTheme();
  const pressed = useSharedValue(0);

  const style = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - pressed.value * 0.02 }],
  }));

  return (
    <Animated.View style={[style, { opacity: disabled ? 0.55 : 1 }]}>
      <GlassSurface
        radiusKey="xl"
        intensity="md"
        tintStrength={selected ? 'strong' : 'medium'}
        sheen
        bordered
        accentGlow={selected}
        style={selected ? { borderColor: theme.accent, borderWidth: 1 } : undefined}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected, disabled }}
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
          <RoleVisual kind={visual} accent={selected ? theme.accent : theme.text.tertiary} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
              <Text variant="h3" tone="primary" weight="600">
                {title}
              </Text>
              {badge ? (
                <View
                  style={{
                    paddingHorizontal: space[2],
                    paddingVertical: 2,
                    borderRadius: radius.pill,
                    backgroundColor: theme.border,
                  }}
                >
                  <Text variant="caption" tone="secondary" weight="600">
                    {badge}
                  </Text>
                </View>
              ) : null}
            </View>
            <Text variant="bodySm" tone="secondary" style={{ marginTop: 4 }}>
              {subtitle}
            </Text>
          </View>
        </Pressable>
      </GlassSurface>
    </Animated.View>
  );
}

function RoleVisual({ kind, accent }: { kind: 'circle' | 'grid'; accent: string }) {
  const size = 56;
  if (kind === 'circle') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: size,
            height: size,
            borderRadius: size / 2,
            borderWidth: 1.5,
            borderColor: accent,
            position: 'absolute',
          }}
        />
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: accent }} />
      </View>
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 4,
      }}
    >
      {Array.from({ length: 4 }).map((_, i) => (
        <View
          key={i}
          style={{
            width: (size - 4) / 2,
            height: (size - 4) / 2,
            borderRadius: 6,
            borderWidth: 1,
            borderColor: accent,
            backgroundColor: i === 0 ? accent : 'transparent',
          }}
        />
      ))}
    </View>
  );
}
