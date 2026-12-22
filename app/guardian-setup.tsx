import { Redirect, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import { ProfileCheckState } from '@/src/components/ProfileCheckState';
import {
  Button,
  DateField,
  FieldError,
  FormMessage,
  HeaderTextButton,
  Input,
  Segment,
  Stack,
  Text,
  TickBox,
  useToast,
} from '@/src/design/components';
import { useFormErrors } from '@/src/design/use-form-errors';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { SIGNED_OUT_ENTRY_ROUTE } from '@/src/lib/auth-routes';
import { serverErrorToFormErrors, type FieldErrorMap } from '@/src/lib/form-errors';
import {
  GUARDIAN_SETUP_CODES,
  GUARDIAN_SETUP_FIELDS,
  GUARDIAN_SETUP_ISSUE_ALIASES,
  GUARDIAN_SETUP_KEYS,
  guardianSetupBody,
  guardianSetupErrorKeys,
  submitGuardianSetup,
  type GuardianSetupField,
} from '@/src/lib/guardian-setup';
import { LOCATION_PICK_MODES } from '@/src/lib/location-search';
import { SIGNED_IN_GATE_HREF } from '@/src/lib/route-access';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { setUpGuardianProfile } from '@/src/lib/talent-client';
import { valueLabelKey } from '@/src/lib/value-lists';
import { AuthScreen } from '@/src/screens/auth/AuthScreen';
import { LocationField } from '@/src/screens/location/LocationField';
import { FieldBlock } from '@/src/screens/projects/RoleFormFields';
import { GUARDIAN_CHILD_AGE_LIMIT_YEARS } from '@/src/shared/dto/guardian';
import { RoleGenderValues, type RoleGender } from '@/src/shared/enums';
import type { EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import { markGuardianMinorsOff, refreshPublicFeatures, useGuardianMinors } from '@/src/store/public-features';
import { markProfilePresent, useSession } from '@/src/store/session';

// =============================================================================
// Guardian-managed profile (B7) — /guardian-setup. A guardian account (a
// parent or legal guardian, `user.guardian`) makes its child's profile here
// instead of the talent wizard: the root gate sends it, and so does a 409
// GUARDIAN_SETUP_REQUIRED from the wizard.
//   * The guardian's own name (the account's, to start with), the child's
//     display name, date of birth (under 18, not in the future), gender,
//     governorate, and the consent tick, which Continue waits for.
//   * POST /talents/me/guardian-setup; a 200 repeat is a success like 201.
//     Then the gate takes over (the profile is there).
//   * Every refusal is said on the form (src/lib/guardian-setup.ts).
//   * Only while the guardian switch is on. Off (or once a 403
//     ACCOUNT_TYPE_UNAVAILABLE says it went off), the screen sends nothing
//     and says calmly that the setup is not open, with Try again.
// Sign out trailing is the only way out, as on Choose your account.
// Guarded like the talent wizard: signed out → the entry; a typeless or
// non-talent account → the root gate. Not on `user.guardian` or the local
// switch: the wizard's 409 GUARDIAN_SETUP_REQUIRED sends an account here
// before either may say so, and the closed state covers the switch.
// =============================================================================

type Field = GuardianSetupField;

/** The child's date of birth runs from 18 years ago (exclusive) to today. */
function childDobBounds(now: Date): { min: Date; max: Date } {
  const max = new Date(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const min = new Date(max);
  min.setFullYear(min.getFullYear() - GUARDIAN_CHILD_AGE_LIMIT_YEARS);
  min.setDate(min.getDate() + 1);
  return { min, max };
}

export default function GuardianSetupScreen() {
  const session = useSession();
  if (session.status === 'loading') return <ProfileCheckState />;
  if (session.status === 'signed-out') return <Redirect href={SIGNED_OUT_ENTRY_ROUTE as never} />;
  if (!session.pair.user.roleConfirmed || session.pair.user.role !== 'TALENT') return <Redirect href="/" />;
  return <GuardianSetupForm key={session.pair.user.id} accountName={session.pair.user.fullName ?? ''} />;
}

function GuardianSetupForm({ accountName }: { accountName: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const guardianMinors = useGuardianMinors();

  const [guardianName, setGuardianName] = useState(accountName);
  const [displayName, setDisplayName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState<RoleGender | null>(null);
  const [governorate, setGovernorate] = useState<EgyptGovernorate | null>(null);
  const [consent, setConsent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  const inFlight = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [bounds] = useState(() => childDobBounds(new Date()));

  const form = { guardianName, displayName, dob, gender, governorate, consent };
  const errorKeys = guardianSetupErrorKeys(form);
  const errors: FieldErrorMap<Field> = {};
  for (const field of GUARDIAN_SETUP_FIELDS) {
    const key = errorKeys[field];
    if (key) errors[field] = t(key);
  }
  const formErrors = useFormErrors<Field>({ order: GUARDIAN_SETUP_FIELDS, errors, values: form, scrollRef });

  const signOut = <HeaderTextButton label={t('common.signOut')} onPress={() => void signOutToWelcome(router)} />;

  async function checkAgain() {
    setChecking(true);
    await refreshPublicFeatures({ force: true });
    setChecking(false);
  }

  async function onContinue() {
    if (inFlight.current) return;
    if (!formErrors.validate()) return;
    const body = guardianSetupBody(form);
    if (!body) return;
    inFlight.current = true;
    setSubmitting(true);
    formErrors.setMessage(null);
    try {
      const outcome = await submitGuardianSetup({ guardianMinors, body, send: setUpGuardianProfile });
      if (outcome.kind === 'done' || outcome.kind === 'exists') {
        if (outcome.kind === 'done') toast.showSuccess(t('guardian.setup.done'));
        else toast.showInfo(t(GUARDIAN_SETUP_KEYS.exists));
        markProfilePresent();
        router.replace(SIGNED_IN_GATE_HREF as never);
        return;
      }
      if (outcome.kind === 'unavailable') {
        // The switch went off: the closed state below takes the screen.
        markGuardianMinorsOff();
        void refreshPublicFeatures({ force: true });
        return;
      }
      const placed =
        outcome.error instanceof ApiError
          ? serverErrorToFormErrors(outcome.error, t, {
              fields: GUARDIAN_SETUP_FIELDS,
              aliases: GUARDIAN_SETUP_ISSUE_ALIASES,
              codes: GUARDIAN_SETUP_CODES,
            })
          : null;
      if (placed) formErrors.showServerErrors(placed);
      else formErrors.setMessage(apiErrorCopy(outcome.error, t, { fallbackKey: 'guardian.setup.errors.submit' }));
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  if (!guardianMinors) {
    return (
      <AuthScreen
        title={t('guardian.setup.title')}
        actions={signOut}
        footer={
          <Button
            label={t('common.retry')}
            variant="outline"
            size="lg"
            fullWidth
            loading={checking}
            onPress={() => void checkAgain()}
          />
        }
      >
        <Text variant="callout" tone="secondary">
          {t('guardian.setup.closed')}
        </Text>
      </AuthScreen>
    );
  }

  return (
    <AuthScreen
      title={t('guardian.setup.title')}
      actions={signOut}
      scrollRef={scrollRef}
      footer={
        <>
          <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
          <Button
            label={t('common.continue')}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            onPress={() => void onContinue()}
          />
        </>
      }
    >
      <Text variant="callout" tone="secondary">
        {t('guardian.setup.note')}
      </Text>
      <Stack gap={4}>
        <Input
          label={t('guardian.setup.guardianName')}
          value={guardianName}
          onChangeText={setGuardianName}
          ref={formErrors.inputRef('guardianName')}
          onBlur={() => formErrors.blur('guardianName')}
          error={formErrors.errorFor('guardianName')}
          maxLength={120}
          autoCapitalize="words"
          autoComplete="name"
        />
        <Input
          label={t('guardian.setup.childName')}
          value={displayName}
          onChangeText={setDisplayName}
          ref={formErrors.inputRef('displayName')}
          onBlur={() => formErrors.blur('displayName')}
          error={formErrors.errorFor('displayName')}
          maxLength={80}
          autoCapitalize="words"
          autoComplete="off"
        />
        <View ref={formErrors.fieldRef('dob')} collapsable={false}>
          <DateField
            label={t('guardian.setup.dob')}
            placeholder={t('wizard.basics.dobPlaceholder')}
            value={dob ? `${dob}T00:00:00.000Z` : null}
            onChange={(iso) => setDob(iso.slice(0, 10))}
            error={formErrors.errorFor('dob')}
            minDate={bounds.min}
            maxDate={bounds.max}
          />
        </View>
        <FieldBlock
          label={t('wizard.basics.gender')}
          error={formErrors.errorFor('gender')}
          fieldRef={formErrors.fieldRef('gender')}
          errorRef={formErrors.errorRef('gender')}
        >
          <Segment<RoleGender>
            value={gender}
            onChange={setGender}
            options={RoleGenderValues.map((value) => ({
              value,
              // The value lists' labels: the key this used before did not exist.
              label: t(valueLabelKey('gender', value)),
            }))}
          />
        </FieldBlock>
        <View ref={formErrors.fieldRef('governorate')} collapsable={false}>
          <LocationField
            mode={LOCATION_PICK_MODES.GOVERNORATE}
            label={t('wizard.location.governorate')}
            value={governorate ? { governorate, city: null } : null}
            onChange={(picked) => setGovernorate(picked.governorate)}
            error={formErrors.errorFor('governorate')}
          />
        </View>
        <View ref={formErrors.fieldRef('consent')} collapsable={false}>
          <TickBox
            label={t('guardian.setup.consent')}
            checked={consent}
            disabled={submitting}
            onToggle={() => setConsent((value) => !value)}
          />
          {formErrors.errorFor('consent') ? (
            <FieldError ref={formErrors.errorRef('consent')} message={formErrors.errorFor('consent')!} />
          ) : null}
        </View>
      </Stack>
    </AuthScreen>
  );
}
