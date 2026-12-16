import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AccountTypeCard } from '@/src/components/AccountTypeCard';
import { ConsentCheckbox } from '@/src/components/ConsentCheckbox';
import FunnelHeader from '@/src/components/FunnelHeader';
import {
  BottomBar,
  Button,
  FieldError,
  SCREEN_EDGES_ABOVE_BOTTOM_BAR,
  Stack,
  Text,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { AUTH_ROUTES, SIGNED_OUT_ENTRY_ROUTE, intentParams } from '@/src/lib/auth-routes';
import { loadSignupConfig } from '@/src/lib/referral-client';
import { safeBack } from '@/src/lib/safe-back';
import {
  accountTypeDraftPatch,
  accountTypeNoteKey,
  accountTypeSelectionsForEmail,
  ACCOUNT_TYPE_FIELDS,
  accountTypeIssues,
  type AccountTypeField,
  hasSignupTicket,
  type SignupRole,
} from '@/src/lib/signup-flow';
import { LEGAL_DOC_VERSIONS } from '@/src/shared/constants/legal';
import { Roles } from '@/src/shared/enums';
import { getFunnel, patchFunnel } from '@/src/store/funnel';
import { setPrelaunchRole } from '@/src/store/prelaunchRole';

// =============================================================================
// Choose your account type (round 4 set 2) — new users only. Reached from the
// code screen when the server answers SIGNUP_REQUIRED; an address that
// already has an account signs in there and never sees this screen. Someone
// who pressed Sign in and has no account gets a line under the title saying
// so (`intent` param).
// -----------------------------------------------------------------------------
// Two role cards (radio: ink outline + filled check, never colour alone), the
// consent tick with the Terms and Privacy documents one tap away, the
// language button, and Continue — disabled until a role is picked AND consent
// is ticked. This is the only place consent is taken; its versions travel in
// the `signup` block of the last verify. Nothing is sent from here: Continue
// writes role + consent to the sign-up draft and opens the name step, with
// the checked code still in hand.
// =============================================================================

export default function AccountTypeScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; code?: string; intent?: string }>();
  const noteKey = accountTypeNoteKey(params.intent);
  const ticket = hasSignupTicket(params);
  const email = params.email ?? '';
  const code = params.code ?? '';

  const [role, setRole] = useState<SignupRole | null>(null);
  const [consent, setConsent] = useState(false);
  const [saving, setSaving] = useState(false);
  // Set by the first tap: a late restore must not undo what the user chose.
  const edited = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  // Round 4 (F): Continue stays enabled; pressed with something missing,
  // each part says so under itself and the first is brought into view.
  const issues = accountTypeIssues({ role, consent });
  const errors: Partial<Record<AccountTypeField, string>> = {};
  for (const field of ACCOUNT_TYPE_FIELDS) {
    const key = issues[field];
    if (key) errors[field] = t(key);
  }
  const formErrors = useFormErrors({
    order: ACCOUNT_TYPE_FIELDS,
    errors,
    values: { role, consent },
    scrollRef,
  });

  // Talent referral program: read the server switch early, so the talent's
  // name step knows whether to show the Referral code field (cached 60 s).
  useEffect(() => {
    void loadSignupConfig();
  }, []);

  // Coming back to this address's own draft (Back from the name step after
  // the app was reopened, a second code): restore what was picked.
  useEffect(() => {
    if (!ticket) return;
    let cancelled = false;
    void getFunnel().then((draft) => {
      if (cancelled || edited.current) return;
      const restored = accountTypeSelectionsForEmail(draft, email, LEGAL_DOC_VERSIONS);
      setRole(restored.role);
      setConsent(restored.consent);
    });
    return () => {
      cancelled = true;
    };
  }, [ticket, email]);

  if (!ticket) return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;

  const pick = (next: SignupRole) => {
    edited.current = true;
    setRole(next);
  };

  const toggleConsent = () => {
    edited.current = true;
    setConsent((value) => !value);
  };

  const openLegal = (tab: 'terms' | 'privacy') => {
    router.push({
      pathname: AUTH_ROUTES.Legal,
      params: { tab, from: SIGNED_OUT_ENTRY_ROUTE },
    } as never);
  };

  const onContinue = async () => {
    if (saving || !formErrors.validate() || role === null) return;
    setSaving(true);
    try {
      const draft = await getFunnel();
      await patchFunnel(accountTypeDraftPatch(draft, role, email, LEGAL_DOC_VERSIONS));
      // Also the card /role pre-selects if confirming the role fails later.
      await setPrelaunchRole(role).catch(() => undefined);
      router.push({
        pathname: AUTH_ROUTES.Name,
        params: { email, code, ...intentParams(params.intent) },
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={SCREEN_EDGES_ABOVE_BOTTOM_BAR} style={{ flex: 1 }}>
        <FunnelHeader onBack={() => safeBack(router, SIGNED_OUT_ENTRY_ROUTE as never)} showLanguage />

        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[5],
            paddingBottom: space[6],
            gap: space[6],
          }}
        >
          <WithPageIllustration kind="two-passes">
            <Stack gap={1}>
              <Text variant="title1" accessibilityRole="header">
                {t('auth.accountType.title')}
              </Text>
              {/* Came in through Sign in with an address that has no account:
                  one line saying why this is now a sign-up. */}
              {noteKey ? (
                <Text variant="callout" tone="secondary">
                  {t(noteKey)}
                </Text>
              ) : null}
            </Stack>
          </WithPageIllustration>

          <Stack gap={3} ref={formErrors.fieldRef('role')} collapsable={false}>
            <Stack gap={3} accessibilityRole="radiogroup" accessibilityLabel={t('auth.accountType.title')}>
              <AccountTypeCard
                kind="talent"
                title={t('welcome.adult.title')}
                sub={t('welcome.adult.sub')}
                selected={role === Roles.TALENT}
                onPress={() => pick(Roles.TALENT)}
              />
              <AccountTypeCard
                kind="producer"
                title={t('welcome.agent.title')}
                sub={t('welcome.agent.sub')}
                selected={role === Roles.PRODUCER}
                onPress={() => pick(Roles.PRODUCER)}
              />
            </Stack>
            {formErrors.errorFor('role') ? (
              <FieldError
                ref={formErrors.errorRef('role')}
                message={formErrors.errorFor('role') as string}
              />
            ) : null}
          </Stack>

          <Stack gap={2} ref={formErrors.fieldRef('consent')} collapsable={false}>
            <ConsentCheckbox
              checked={consent}
              onToggle={toggleConsent}
              lead={t('auth.signup.consentAgree')}
              termsLabel={t('auth.signup.consentTerms')}
              joiner={t('auth.signup.consentAnd')}
              privacyLabel={t('auth.signup.consentPrivacy')}
              tail={t('auth.signup.consentEnd')}
              onOpenTerms={() => openLegal('terms')}
              onOpenPrivacy={() => openLegal('privacy')}
            />
            {formErrors.errorFor('consent') ? (
              <FieldError
                ref={formErrors.errorRef('consent')}
                message={formErrors.errorFor('consent') as string}
              />
            ) : null}
          </Stack>
        </ScrollView>

        <BottomBar>
          <Button
            label={t('common.continue')}
            variant="primary"
            size="lg"
            fullWidth
            loading={saving}
            onPress={() => void onContinue()}
          />
        </BottomBar>
      </SafeAreaView>
    </View>
  );
}
