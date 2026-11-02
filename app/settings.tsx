import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import {
  BackLink,
  ScreenShell,
  Segment,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme, useThemePreference } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { setAppLocale, type AppLocale } from '@/src/i18n';
import { ApiError, apiRequest } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { THEME_PREFERENCES } from '@/src/lib/theme-preference';
import { clearSession } from '@/src/store/session';

// =============================================================================
// Settings screen — Sprint 10.
// -----------------------------------------------------------------------------
// Three sections:
//   Language   — ar/en segment. Switching flips the bridge-level RTL direction,
//                which requires a JS reload (see src/i18n/index.ts), so the
//                change sits behind a confirm alert. The backend locale sync
//                (PATCH /v1/me/locale) rides the existing app/_layout.tsx
//                effect that fires on i18n.language change.
//   Appearance — System/Light/Dark segment bound to the theme-preference
//                context (src/design/theme.ts). Applies instantly, persists
//                via AsyncStorage (src/lib/theme-preference.ts).
//   Account    — sign out (same flow as the profile tab) and delete account
//                (confirm alert → DELETE /v1/me → toast + sign out).
// =============================================================================

/** Backend account resource — DELETE removes the signed-in user. */
const ME_PATH = '/me';
/** Server error code for a suspended account trying to delete itself. */
const ACCOUNT_SUSPENDED_CODE = 'ACCOUNT_SUSPENDED';

function SettingsScreen() {
  const { t, i18n } = useTranslation();
  const lang: AppLocale = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const { preference, setPreference } = useThemePreference();
  const [deleting, setDeleting] = useState(false);

  // ---------------------------------------------------------------------------
  // Language
  // ---------------------------------------------------------------------------
  const switchLocale = async (next: AppLocale) => {
    await setAppLocale(next);
  };

  const onLanguageSelect = (next: AppLocale) => {
    if (next === lang) return;
    // ar ↔ en always flips direction, so the switch always reloads the app —
    // warn before doing it.
    confirmSheet.show({
      title: t('settings.rtlRestartTitle'),
      message: t('settings.rtlRestartBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('settings.rtlRestartConfirm'),
          variant: 'primary',
          onPress: () => void switchLocale(next),
        },
      ],
    });
  };

  // ---------------------------------------------------------------------------
  // Account
  // ---------------------------------------------------------------------------
  const onSignOut = async () => {
    // Same flow as the profile tab (app/(tabs)/index.tsx).
    await clearSession();
    router.replace('/welcome');
  };

  const deleteAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await apiRequest<void>(ME_PATH, { method: 'DELETE' });
      toast.showSuccess(t('settings.deleteDone'));
      await clearSession();
      router.replace('/welcome');
    } catch (err) {
      // A suspended account cannot delete itself (it would hide the
      // suspension); the server says so with ACCOUNT_SUSPENDED and the only
      // way forward is support.
      if (err instanceof ApiError && err.code === ACCOUNT_SUSPENDED_CODE) {
        confirmSheet.show({
          title: t('settings.errors.suspendedTitle'),
          message: t('settings.errors.suspended', { email: t('settings.supportEmail') }),
          actions: [{ label: t('common.ok'), variant: 'primary', onPress: () => undefined }],
        });
        return;
      }
      toast.showError(
        apiErrorCopy(err, t, { fallbackKey: 'settings.errors.delete' }),
      );
    } finally {
      setDeleting(false);
    }
  };

  const onDeleteAccount = () => {
    confirmSheet.show({
      title: t('settings.deleteConfirmTitle'),
      message: t('settings.deleteConfirmBody'),
      cancelLabel: t('common.cancel'),
      actions: [
        {
          label: t('settings.deleteConfirmCta'),
          variant: 'destructive',
          onPress: () => void deleteAccount(),
        },
      ],
    });
  };

  return (
    <ScreenShell>
      {/* Header — back affordance, consistent with other detail screens. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        <BackLink onPress={() => safeBack(router, '/(tabs)')} />
      </View>

      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingBottom: space[16],
        }}
      >
        <Stack gap={6}>
          <Text variant="display" tone="primary">
            {t('settings.title')}
          </Text>

          {/* Language */}
          <Stack gap={3}>
            <SectionLabel label={t('settings.language')} />
            <Segment<AppLocale>
              value={lang}
              onChange={onLanguageSelect}
              options={[
                { value: 'ar', label: t('settings.languageArabic') },
                { value: 'en', label: t('settings.languageEnglish') },
              ]}
            />
          </Stack>

          {/* Appearance */}
          <Stack gap={3}>
            <SectionLabel label={t('settings.theme')} />
            <Segment
              value={preference}
              onChange={setPreference}
              options={[
                { value: THEME_PREFERENCES.SYSTEM, label: t('settings.themeSystem') },
                { value: THEME_PREFERENCES.LIGHT, label: t('settings.themeLight') },
                { value: THEME_PREFERENCES.DARK, label: t('settings.themeDark') },
              ]}
            />
          </Stack>

          {/* Notifications — informational only. See notification-tiers.tsx
              for why there are no toggles here. */}
          <Stack gap={3}>
            <SectionLabel label={t('settings.notifications')} />
            <SettingsRow
              label={t('settings.notificationTiers')}
              onPress={() => router.push('/notification-tiers')}
            />
          </Stack>

          {/* Legal — the documents the user agreed to at signup. */}
          <Stack gap={3}>
            <SectionLabel label={t('settings.legal')} />
            <Stack gap={2}>
              <SettingsRow
                label={t('settings.terms')}
                onPress={() => router.push('/legal?tab=terms' as never)}
              />
              <SettingsRow
                label={t('settings.privacy')}
                onPress={() => router.push('/legal?tab=privacy' as never)}
              />
            </Stack>
          </Stack>

          {/* Account */}
          <Stack gap={3}>
            <SectionLabel label={t('settings.account')} />
            <Stack gap={2}>
              <SettingsRow label={t('settings.signOut')} onPress={() => void onSignOut()} />
              <SettingsRow
                label={t('settings.deleteAccount')}
                tone="danger"
                onPress={onDeleteAccount}
                disabled={deleting}
              />
            </Stack>
          </Stack>
        </Stack>
      </ScrollView>
    </ScreenShell>
  );
}

function SectionLabel({ label }: { label: string }) {
  return (
    <Text variant="label" tone="tertiary" weight="600">
      {label}
    </Text>
  );
}

// =============================================================================
// SettingsRow — outlined-card list row (1px border, radius 16). Row height
// clears the 44pt touch target; flexDirection 'row' + logical paddings flip
// automatically under I18nManager RTL.
//
// Primary by default; only the destructive row (Delete account) is red —
// Log out is not destructive and is not styled as such.
// =============================================================================
function SettingsRow({
  label,
  onPress,
  disabled = false,
  tone = 'primary',
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'danger' | 'primary';
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      style={({ pressed }) => ({
        minHeight: 44,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: space[4],
        paddingVertical: space[3],
        borderWidth: 1,
        borderColor: theme.border,
        borderRadius: radius.md,
        backgroundColor: pressed ? theme.chip : theme.surface,
        opacity: disabled ? 0.5 : 1,
      })}
    >
      <Text variant="label" tone={tone} weight="600" compact>
        {label}
      </Text>
    </Pressable>
  );
}

export default withAuthRoute(SettingsScreen);
