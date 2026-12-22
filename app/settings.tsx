import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';

import {
  ListGroup,
  ListRow,
  NativeHeader,
  useGlassAllowed,
  Segment,
  Stack,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useMotionEffectsSwitch } from '@/hooks/use-motion-effects';
import { useAccessibilitySettings } from '@/hooks/use-accessibility-settings';
import { useTheme, useThemePreference } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { setAppLocale, type AppLocale } from '@/src/i18n';
import { ApiError, apiRequest } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { motionEffectsState, MotionEffectsStates } from '@/src/lib/motion';
import { TipPlacements } from '@/src/lib/notification-tip';
import { withAuthRoute } from '@/src/lib/route-guard';
import { THEME_PREFERENCES } from '@/src/lib/theme-preference';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { TIP_BUTTON_KEY } from '@/src/screens/notifications/NotificationsOffTip';
import { PrivacySwitchRow } from '@/src/screens/privacy/PrivacySwitchRow';
import { useAccountPlan } from '@/src/screens/plan/use-account-plan';
import { planCopyKeys } from '@/src/lib/plan';
import { useNotificationsOffTip } from '@/src/screens/notifications/use-notifications-off-tip';
import { usePushPermission } from '@/src/lib/use-push-permission';
import { Roles } from '@/src/shared/enums';
import { setMotionEffects } from '@/src/store/motion-effects';
import { useSession } from '@/src/store/session';

// =============================================================================
// Settings screen — Sprint 10.
// -----------------------------------------------------------------------------
// Three sections:
//   Language   — ar/en segment. Applies at once, layout direction included
//                (no reload, no confirm; see src/i18n/index.ts) and persists.
//                The backend locale sync (PATCH /v1/me/locale) rides the
//                app/_layout.tsx effect that fires on i18n.language change.
//   Appearance — System/Light/Dark segment bound to the theme-preference
//                context (src/design/theme.ts). Applies instantly, persists
//                via AsyncStorage (src/lib/theme-preference.ts).
//   Motion     — the Motion effects switch (src/store/motion-effects.ts):
//                off, backgrounds stand still and there is no ripple, enter
//                animation or gliding lens. The system Reduce Motion setting
//                does the same whatever the switch says; the subtitle says so.
//   Plan       — FREE or PRO (contract B4), opens /plan. No charge.
//   Legal      — Terms, Privacy, and Your agreements (the stored ticks).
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
  const session = useSession();
  const isTalent = session.status === 'signed-in' && session.pair.user.role === Roles.TALENT;
  const plan = useAccountPlan();
  const isProducer = session.status === 'signed-in' && session.pair.user.role === Roles.PRODUCER;
  // C2: the OS permission as a status row. Off is tappable and does the
  // most direct thing the OS still allows (see notification-tip.ts).
  const pushPermission = usePushPermission();
  const pushTip = useNotificationsOffTip(TipPlacements.Settings);

  // ---------------------------------------------------------------------------
  // Language
  // ---------------------------------------------------------------------------
  const onLanguageSelect = (next: AppLocale) => {
    if (next === lang) return;
    void setAppLocale(next);
  };

  // ---------------------------------------------------------------------------
  // Motion effects
  // ---------------------------------------------------------------------------
  const motionEffects = useMotionEffectsSwitch();
  const { reduceMotion } = useAccessibilitySettings();
  const motionState = motionEffectsState({ motionEffects, reduceMotion });
  // Name Liquid Glass only where glass is really drawn (not on Android, older
  // iOS, or under Reduce Transparency / Increase Contrast).
  const glass = useGlassAllowed();
  const motionSubtitle = t(
    motionState === MotionEffectsStates.On
      ? glass
        ? 'settings.motionEffectsOnGlass'
        : 'settings.motionEffectsOn'
      : motionState === MotionEffectsStates.SystemReduced
        ? 'settings.motionEffectsSystem'
        : 'settings.motionEffectsOff',
  );
  const onMotionEffectsChange = (next: boolean) => {
    void setMotionEffects(next);
    toast.showInfo(t(next ? 'settings.motionEffectsEnabled' : 'settings.motionEffectsDisabled'));
  };

  // ---------------------------------------------------------------------------
  // Account
  // ---------------------------------------------------------------------------
  const onSignOut = async () => {
    // Same flow as the profile tab (app/(tabs)/me.tsx).
    await signOutToWelcome(router);
  };

  const deleteAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await apiRequest<void>(ME_PATH, { method: 'DELETE' });
      toast.showSuccess(t('settings.deleteDone'));
      await signOutToWelcome(router);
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
      // A producer also loses their project teams (UX phase B6).
      message: isProducer
        ? `${t('settings.deleteConfirmBody')}\n\n${t('settings.deleteConfirmProducer')}`
        : t('settings.deleteConfirmBody'),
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
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <NativeHeader title={t('settings.title')} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[4],
          paddingBottom: space[16],
          gap: space[8],
        }}
      >
        {/* Language and appearance are views of one setting each: segmented
            controls (HIG), each under a plain footnote header. */}
        <WithPageIllustration kind="mixer">
          <Stack gap={2}>
            <SectionHeader label={t('settings.language')} />
            <Segment<AppLocale>
              value={lang}
              onChange={onLanguageSelect}
              options={[
                { value: 'ar', label: t('settings.languageArabic') },
                { value: 'en', label: t('settings.languageEnglish') },
              ]}
            />
          </Stack>
        </WithPageIllustration>

        <Stack gap={2}>
          <SectionHeader label={t('settings.theme')} />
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

        <ListGroup>
          <PrivacySwitchRow
            title={t('settings.motionEffects')}
            hint={motionSubtitle}
            value={motionEffects}
            onValueChange={onMotionEffectsChange}
          />
        </ListGroup>

        {/* Notifications — informational only. See notification-tiers.tsx
            for why there are no toggles here. */}
        <ListGroup header={t('settings.notifications')}>
          {pushTip.decision.show ? (
            <ListRow
              title={t('notifTip.settingsRow')}
              value={t('notifTip.statusOff')}
              accessibilityHint={t(TIP_BUTTON_KEY[pushTip.decision.button])}
              disabled={pushTip.busy}
              onPress={pushTip.onAction}
            />
          ) : pushPermission?.status === 'granted' ? (
            <ListRow title={t('notifTip.settingsRow')} value={t('notifTip.statusOn')} />
          ) : null}
          <ListRow title={t('settings.notificationTiers')} onPress={() => router.push('/notification-tiers')} />
        </ListGroup>

        {/* Privacy (talent): who can see the profile (P-10) and the block
            list (N-07). Producers have neither setting. */}
        {isTalent ? (
          <ListGroup header={t('visibility.settingsGroup')}>
            <ListRow title={t('visibility.title')} onPress={() => router.push('/share-visibility' as never)} />
            <ListRow title={t('blockedList.title')} onPress={() => router.push('/blocked-accounts' as never)} />
          </ListGroup>
        ) : null}

        {/* Plan (contract B4): FREE or PRO, for both roles; nothing is charged. */}
        <ListGroup>
          <ListRow
            title={t('plan.title')}
            value={t(planCopyKeys(plan).name)}
            onPress={() => router.push('/plan' as never)}
          />
        </ListGroup>

        {/* Legal — the documents the user agreed to at signup, and every
            tick given since (contract B5, read-only). */}
        <ListGroup header={t('settings.legal')}>
          <ListRow title={t('settings.terms')} onPress={() => router.push('/legal?tab=terms' as never)} />
          <ListRow title={t('settings.privacy')} onPress={() => router.push('/legal?tab=privacy' as never)} />
          <ListRow title={t('consents.list.title')} onPress={() => router.push('/agreements' as never)} />
        </ListGroup>

        {/* Account. Sign out is not destructive; only Delete is red, with no
            chevron because it opens a confirmation, not a screen. */}
        <ListGroup header={t('settings.account')}>
          <ListRow title={t('settings.signOut')} chevron={false} onPress={() => void onSignOut()} />
          <ListRow
            title={t('settings.deleteAccount')}
            tone="danger"
            chevron={false}
            onPress={onDeleteAccount}
            disabled={deleting}
          />
        </ListGroup>
      </ScrollView>
    </View>
  );
}

function SectionHeader({ label }: { label: string }) {
  return (
    <Text variant="footnote" tone="secondary" accessibilityRole="header" style={{ paddingHorizontal: space[4] }}>
      {label}
    </Text>
  );
}

export default withAuthRoute(SettingsScreen);
