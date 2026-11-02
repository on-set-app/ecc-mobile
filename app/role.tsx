import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { MIN_TOUCH_TARGET, radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { setRole as setRoleApi } from '@/src/lib/auth-client';
import { Roles, type UserRole } from '@/src/shared/enums';
import { getPrelaunchRole } from '@/src/store/prelaunchRole';
import { clearSession, markRoleConfirmed } from '@/src/store/session';

type SelectableRole = typeof Roles.TALENT | typeof Roles.PRODUCER;

export default function RoleScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const [selected, setSelected] = useState<SelectableRole | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [preSelectedFromSplash, setPreSelectedFromSplash] = useState(false);
  const toast = useToast();

  useEffect(() => {
    void (async () => {
      const saved = await getPrelaunchRole();
      if (saved === Roles.TALENT || saved === Roles.PRODUCER) {
        setSelected(saved);
        setPreSelectedFromSplash(true);
      }
    })();
  }, []);

  const onSignOut = async () => {
    await clearSession();
    router.replace('/welcome');
  };

  const onContinue = async () => {
    if (!selected || submitting) return;
    setSubmitting(true);
    try {
      // Phase 3: accountType is derived from the role — this screen (like
      // the welcome cards) can only produce Adult talent or Agent/Client;
      // KID_TALENT stays unconfirmable until the Phase 10 guardian flow.
      await setRoleApi({
        role: selected,
        accountType: selected === Roles.TALENT ? 'ADULT_TALENT' : 'AGENT_CLIENT',
      });
      // Critical: update local session so subsequent navigation through
      // app/index.tsx sees roleConfirmed=true. Without this, the user can
      // be bounced back to /role on the next route change, and probeProfile
      // returns 'missing' (short-circuit on roleConfirmed) so a returning
      // user gets pushed through onboarding redundantly.
      markRoleConfirmed(selected);
      // Route directly to '/' so app/index.tsx can decide whether to send
      // the user to onboarding (new user) or (tabs) (returning user with
      // an existing profile). Hard-coding /talent-onboarding or
      // /producer-onboarding here forces returning users through the
      // onboarding form even when their profile already exists.
      router.replace('/');
    } catch (err) {
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'role.errors.generic' }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      <View style={{ flex: 1, paddingHorizontal: space[5], paddingTop: space[2] }}>
        {/* A way out: without it, a signed-in user who has not picked an
            account type was stuck here (every route sends them back). */}
        <Pressable
          onPress={() => void onSignOut()}
          accessibilityRole="button"
          style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignSelf: 'flex-start' }}
        >
          <Text variant="label" tone="secondary">
            {t('common.signOut')}
          </Text>
        </Pressable>
        <View style={{ height: space[4] }} />
        <Stack gap={3}>
          <Text variant="display" tone="primary">
            {preSelectedFromSplash ? t('roleSplash.confirm.title') : t('role.title')}
          </Text>
          <Text variant="body" tone="secondary">
            {preSelectedFromSplash ? t('roleSplash.confirm.subtitle') : t('role.subtitle')}
          </Text>
        </Stack>

        <View style={{ height: space[8] }} />

        <Stack gap={3}>
          {/* Same cards and words as the welcome screen, so the choice
              reads as the same choice wherever it is offered. */}
          <RoleCard
            role={Roles.TALENT}
            title={t('welcome.adult.title')}
            subtitle={t('welcome.adult.sub')}
            selected={selected === Roles.TALENT}
            onPress={() => setSelected(Roles.TALENT)}
            visual="circle"
          />
          <RoleCard
            role={Roles.PRODUCER}
            title={t('welcome.agent.title')}
            subtitle={t('welcome.agent.sub')}
            selected={selected === Roles.PRODUCER}
            onPress={() => setSelected(Roles.PRODUCER)}
            visual="grid"
          />
        </Stack>

        <View style={{ flex: 1 }} />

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
      </SafeAreaView>
    </View>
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
      <View
        style={{
          backgroundColor: theme.surface,
          borderRadius: radius.xl,
          borderWidth: selected ? 1.5 : StyleSheet.hairlineWidth,
          borderColor: selected ? theme.accent : theme.border,
          overflow: 'hidden',
        }}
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
      </View>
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
