import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import {
  ListGroup,
  ListRow,
  useConfirmSheet,
  useGlassAllowed,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useMotionEffectsSwitch } from '@/hooks/use-motion-effects';
import { useAccessibilitySettings } from '@/hooks/use-accessibility-settings';
import { useTheme, useThemePreference } from '@/src/design/theme';
import { setAppLocale, type AppLocale } from '@/src/i18n';
import { ApiError, apiRequest } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { isDarkModeOn, preferenceForDarkMode } from '@/src/lib/dark-mode-switch';
import { motionEffectsState, MotionEffectsStates } from '@/src/lib/motion';
import { planCopyKeys } from '@/src/lib/plan';
import { withAuthRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { SUPPORT_EMAIL } from '@/src/lib/support-requests';
import { usePushPermission } from '@/src/lib/use-push-permission';
import { VERIFY_IDENTITY_ROUTE, VERIFY_PRODUCER_ROUTE } from '@/src/lib/verification-routes';
import { useAccountPlan } from '@/src/screens/plan/use-account-plan';
import { PrivacySwitchRow } from '@/src/screens/privacy/PrivacySwitchRow';
import { SettingsPage } from '@/src/screens/settings/SettingsPage';
import { usePushSwitch } from '@/src/screens/settings/use-push-switch';
import { useVerificationLineKey } from '@/src/screens/settings/use-verification-line';
import { Roles } from '@/src/shared/enums';
import { setMotionEffects } from '@/src/store/motion-effects';
import { useSession } from '@/src/store/session';

// =============================================================================
// Settings — one list of rows, each with its icon box and a second line that
// says where it stands, in this order:
//   Profile / account     — the profile editor for the role.
//   Notifications         — the account's push switch (contract B8; read on
//                           focus, src/lib/push-switch.ts), with a hint that
//                           everything still shows under the bell; then
//                           Notifications on this device, On / Off, which
//                           opens the notification page (the device
//                           permission, how alerts arrive). On a server
//                           without the switch, or until it is read, one
//                           Notifications row with the device's On / Off
//                           opens that page, as before.
//   Language              — the current language; a tap switches to the
//                           other one at once, layout direction included (no
//                           reload; src/i18n/index.ts). The backend locale
//                           sync rides the app/_layout.tsx effect on
//                           i18n.language.
//   Dark mode             — one switch showing the scheme on screen: until
//                           it is touched the app follows the phone; once
//                           flipped, light or dark is stored and holds
//                           (src/lib/dark-mode-switch.ts, theme-preference).
//                           Second line On / Off, shown only: the switch
//                           already announces its state.
//   Motion effects        — the switch (src/store/motion-effects.ts): off,
//                           backgrounds stand still and there is no ripple,
//                           enter animation or gliding lens. The system
//                           Reduce Motion setting does the same whatever the
//                           switch says; the second line says which applies.
//   Privacy & security    — /privacy (visibility and blocks for talent,
//                           safety for both).
//   Identity verification — the account's state, from the same sources as
//                           the Account tab; opens its status page.
//   Plan                  — FREE or PRO (contract B4), opens /plan. No
//                           charge.
//   Help & support, Terms & privacy, Your agreements (every stored tick and
//   legal acceptance, read-only, contract B5), Sign out (asks first, on
//   /sign-out).
// Then, alone and red: Delete my account (confirm sheet → DELETE /v1/me →
// toast + sign out).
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
  const { setPreference } = useThemePreference();
  const [deleting, setDeleting] = useState(false);
  const session = useSession();
  const role = session.status === 'signed-in' ? session.pair.user.role : null;
  const isProducer = role === Roles.PRODUCER;
  const plan = useAccountPlan();
  const pushPermission = usePushPermission();
  const pushSwitch = usePushSwitch();
  const verificationLine = useVerificationLineKey(
    role === Roles.PRODUCER ? 'producer' : role === Roles.TALENT ? 'talent' : null,
  );

  // Two languages, so the row switches to the other one.
  const otherLocale: AppLocale = lang === 'en' ? 'ar' : 'en';
  const languageName = (locale: AppLocale) =>
    t(locale === 'en' ? 'settings.languageEnglish' : 'settings.languageArabic');

  const darkMode = isDarkModeOn(theme.scheme);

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
  // Delete account
  // ---------------------------------------------------------------------------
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
          message: t('settings.errors.suspended', { email: SUPPORT_EMAIL }),
          actions: [{ label: t('common.ok'), variant: 'primary', onPress: () => undefined }],
        });
        return;
      }
      toast.showError(apiErrorCopy(err, t, { fallbackKey: 'settings.errors.delete' }));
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

  const go = (href: string) => router.push(href as never);
  // Unknown where the permission API is missing (Expo Go, web): no second line.
  const notificationsLine =
    pushPermission === null
      ? undefined
      : t(pushPermission.status === 'granted' ? 'settings.on' : 'settings.off');

  return (
    <SettingsPage title={t('settings.title')} onBack={() => safeBack(router, '/(tabs)')}>
      <WithPageIllustration kind="mixer">
        <ListGroup>
          <ListRow
            icon="person.fill"
            title={t('settings.profileAccount')}
            subtitle={t('settings.profileAccountHint')}
            onPress={() => go(isProducer ? '/producer-profile-edit' : '/profile-edit')}
          />
          {pushSwitch.state.kind === 'ready' ? (
            <PrivacySwitchRow
              icon="bell"
              title={t('settings.notifications')}
              hint={t('settings.pushHint')}
              value={pushSwitch.state.pushEnabled}
              disabled={pushSwitch.state.saving}
              onValueChange={pushSwitch.change}
            />
          ) : null}
          <ListRow
            icon={pushSwitch.state.kind === 'ready' ? 'iphone' : 'bell'}
            title={t(pushSwitch.state.kind === 'ready' ? 'notifTip.settingsRow' : 'settings.notifications')}
            subtitle={notificationsLine}
            onPress={() => go('/notification-tiers')}
          />
          <ListRow
            icon="globe"
            title={t('settings.language')}
            subtitle={languageName(lang)}
            chevron={false}
            accessibilityHint={t('settings.languageHint', { language: languageName(otherLocale) })}
            onPress={() => void setAppLocale(otherLocale)}
          />
          <PrivacySwitchRow
            icon="moon"
            title={t('settings.darkMode')}
            subtitle={t(darkMode ? 'settings.on' : 'settings.off')}
            value={darkMode}
            onValueChange={(next) => setPreference(preferenceForDarkMode(next))}
          />
          <PrivacySwitchRow
            icon="sparkles"
            title={t('settings.motionEffects')}
            hint={motionSubtitle}
            value={motionEffects}
            onValueChange={onMotionEffectsChange}
          />
          <ListRow
            icon="lock"
            title={t('settings.privacySecurity')}
            subtitle={t(isProducer ? 'settings.privacySecurityHintProducer' : 'settings.privacySecurityHint')}
            onPress={() => go('/privacy')}
          />
          <ListRow
            icon="checkmark.seal.fill"
            title={t('settings.verification')}
            subtitle={t(verificationLine ?? 'settings.verificationHint')}
            onPress={() => go(isProducer ? VERIFY_PRODUCER_ROUTE : VERIFY_IDENTITY_ROUTE)}
          />
          {/* Plan (contract B4): FREE or PRO, for both roles; nothing is charged. */}
          <ListRow
            icon="star"
            title={t('plan.title')}
            subtitle={t(planCopyKeys(plan).name)}
            onPress={() => go('/plan')}
          />
          <ListRow
            icon="questionmark.circle"
            title={t('settings.support')}
            subtitle={t('settings.supportHint')}
            onPress={() => go('/support')}
          />
          <ListRow
            icon="doc.text"
            title={t('settings.termsPrivacy')}
            subtitle={t('settings.termsPrivacyHint')}
            onPress={() => go('/legal?tab=terms')}
          />
          {/* Every tick and legal acceptance given since sign-up (contract B5, read-only). */}
          <ListRow
            icon="checkmark.circle"
            title={t('consents.list.title')}
            onPress={() => go('/agreements')}
          />
          <ListRow
            icon="rectangle.portrait.and.arrow.right"
            title={t('settings.signOut')}
            subtitle={t('settings.signOutHint')}
            onPress={() => go('/sign-out')}
          />
        </ListGroup>
      </WithPageIllustration>

      {/* Alone and red, with no chevron: it opens a confirmation, not a page. */}
      <ListGroup>
        <ListRow
          title={t('settings.deleteAccount')}
          tone="danger"
          chevron={false}
          onPress={onDeleteAccount}
          disabled={deleting}
        />
      </ListGroup>
    </SettingsPage>
  );
}

export default withAuthRoute(SettingsScreen);
