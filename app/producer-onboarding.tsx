import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import { SCREEN_EDGES_ABOVE_BOTTOM_BAR, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { useFormErrors } from '@/src/design/use-form-errors';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { setPhone } from '@/src/lib/auth-client';
import { phoneSaveErrorPlacement } from '@/src/lib/auth-error-codes';
import {
  issuesToFieldErrors,
  orphanMessage,
  serverErrorToFormErrors,
  type FieldErrorMap,
} from '@/src/lib/form-errors';
import { phoneInputToE164 } from '@/src/lib/phone-input';
import {
  accountTypeChoiceNeeded,
  accountTypeMissing,
  activeAccountTypes,
  producerAccountGroupOrder,
  resolveAccountTypeKey,
} from '@/src/lib/producer-account-types';
import { createProducerProfile, getOwnProducerProfile } from '@/src/lib/producer-client';
import { PRODUCER_ERROR_CODES } from '@/src/lib/producer-error-codes';
import {
  isCompanyTypeRequiredError,
  isProducerProfileExistsError,
  nextProducerStep,
  previousProducerStep,
  producerOnboardingEntryStep,
  producerCreateMode,
  producerOnboardingLanding,
  producerWizardMode,
  settledProducerWizardMode,
  producerWizardSteps,
  type ProducerOnboardingChoice,
  type ProducerOnboardingStep,
  type ProducerWizardMode,
} from '@/src/lib/producer-onboarding-flow';
import {
  PRODUCER_PROFILE_FIELDS,
  asksContactPerson,
  buildCreateProducerProfile,
  producerProfileIssues,
  type ProducerProfileField,
} from '@/src/lib/producer-profile-form';
import { producerEntityType } from '@/src/lib/producer-verification';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { uploadProducerLogo } from '@/src/lib/upload-logo';
import {
  INITIAL_PRODUCER_FORM,
  type PatchProducerForm,
  type ProducerOnboardingForm,
} from '@/src/screens/producer-onboarding/form';
import {
  GroupStep,
  ProfileStep,
  TypeStep,
  VerificationStep,
} from '@/src/screens/producer-onboarding/ProducerOnboardingSteps';
import { ResumeState, WizardActions } from '@/src/screens/producer-onboarding/WizardActions';
import { CreateProducerProfileInput, PRODUCER_ABOUT_MAX } from '@/src/shared/dto/producer';
import type { ProducerAccountGroup, ProducerEntityType } from '@/src/shared/enums';
import type { ProducerAccountTypeTaxonomyView } from '@/src/shared/taxonomy/producer-account-types';
import {
  ensureProducerAccountTypesChecked,
  ensureProducerAccountTypesFresh,
  getProducerAccountTypes,
  refreshProducerAccountTypes,
  useProducerAccountTypes,
} from '@/src/store/producer-account-types';
import {
  clearProducerOnboarding,
  isProducerOnboardingPending,
  markProducerOnboardingPending,
} from '@/src/store/producer-onboarding';
import { markProfilePresent, useSession } from '@/src/store/session';

// =============================================================================
// Producer sign-up (round 4 set 2, PLAN decision 4; set 3 contract §5.3):
// group → type → profile → verification. The order, the set-2 fallback and
// where the wizard ends are src/lib/producer-onboarding-flow; the request is
// src/lib/producer-profile-form; the steps are src/screens/producer-onboarding.
//
// The type step shows only when the picked group has several types to choose
// from; with one (today, every group) it is implied and skipped. Which form
// this is — set 3, or set 2 for a server without the account-type list (404,
// §5.4) — is settled when the group step is left: Continue waits for the
// list's first answer if none has come yet.
//
// The profile is created when the profile step is finished, not at the end:
// a verification can only be filed by an account that has a profile. So the
// verification step has no Back — the answers behind it are saved, and are
// edited from Edit profile. It ends on Create project either way. A logo
// picked on the profile step is uploaded right after the profile exists.
//
// `entityType` is not sent: the server derives it from the group, and the
// step reads it back from the profile it returns.
//
// Because the profile exists before the last step, that step is remembered
// (src/store/producer-onboarding) from the moment the profile is created
// until Start or Later is pressed. An app closed on it opens on it again:
// the root gate sends the account back here, and the wizard opens on the
// verification step with the profile read from the server.
// =============================================================================

/** Where the create-profile schema's paths sit on the profile step. */
const PROFILE_ISSUE_ALIASES: Readonly<Record<string, ProducerProfileField>> = {
  governorate: 'location',
  city: 'location',
};

/** The step bar's label per step. */
const STEP_LABEL_KEYS: Readonly<Record<ProducerOnboardingStep, string>> = {
  group: 'producerWizard.steps.group',
  type: 'producerWizard.steps.type',
  profile: 'producerWizard.steps.about',
  verification: 'producerWizard.steps.verify',
};

export default function ProducerOnboardingScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const session = useSession();
  const userId = session.status === 'signed-in' ? session.pair.user.id : null;
  const profilePresent = session.status === 'signed-in' && session.profileStatus === 'present';

  const accountTypes = useProducerAccountTypes({ refreshIfStale: true });
  const taxonomy = accountTypes.taxonomy;

  // Opens on the verification step when it was left unanswered (see above).
  const [step, setStep] = useState<ProducerOnboardingStep>(() =>
    producerOnboardingEntryStep({ profilePresent, pending: isProducerOnboardingPending() }),
  );
  // Settled when the group step is left; until then, what the list says now.
  const [decidedMode, setDecidedMode] = useState<ProducerWizardMode | null>(null);
  const mode = decidedMode ?? producerWizardMode(accountTypes.support);
  const [form, setForm] = useState<ProducerOnboardingForm>(INITIAL_PRODUCER_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [checking, setChecking] = useState(false);
  // Read synchronously: a group tap while Continue checks the list is held.
  const checkingRef = useRef(false);
  // A type the server refused; never resent (see onTypeRefused).
  const [refusedTypeKey, setRefusedTypeKey] = useState<string | null>(null);
  // The type picked was refused (archived meanwhile): said on the type step.
  const [typeError, setTypeError] = useState<string | undefined>(undefined);
  // Set once the profile exists: what the verification step lists.
  const [entityType, setEntityType] = useState<ProducerEntityType | null>(null);
  // Resuming on the verification step: the profile could not be read.
  const [resumeFailed, setResumeFailed] = useState(false);
  const finishedRef = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const toast = useToast();

  const typeChoice = form.group
    ? accountTypeChoiceNeeded(taxonomy, form.group)
    : producerAccountGroupOrder(taxonomy).some((g) => accountTypeChoiceNeeded(taxonomy, g));
  const steps = producerWizardSteps({ mode, typeChoice });
  const stepIdx = Math.max(0, steps.indexOf(step));
  const contactPerson = asksContactPerson(mode, taxonomy, form.group);
  const groupTypes = form.group ? activeAccountTypes(taxonomy, form.group) : [];

  // Round 4 (F): every problem on the profile step is said under its field —
  // checked when the field is left, all of them on Submit (A-14). The group
  // and type steps need no message: Continue is disabled until a choice is
  // made (a single choice).
  const profileErrors = useMemo(() => {
    const keys = producerProfileIssues(form, { contactPerson });
    const out: FieldErrorMap<ProducerProfileField> = {};
    for (const field of PRODUCER_PROFILE_FIELDS) {
      const key = keys[field];
      if (key) out[field] = t(key, { max: PRODUCER_ABOUT_MAX });
    }
    return out;
  }, [form, contactPerson, t]);
  const formErrors = useFormErrors({
    order: PRODUCER_PROFILE_FIELDS,
    errors: profileErrors,
    values: {
      companyName: form.companyName,
      contactName: form.contactName,
      jobTitle: form.jobTitle,
      location: form.city,
      website: form.website,
      phone: form.phone,
      about: form.about,
      socialLinks: form.socialRaw,
    },
    scrollRef,
  });

  /** Resumed on the verification step: read what the saved profile needs. */
  const loadEntityType = useCallback(() => {
    getOwnProducerProfile()
      .then((profile) => {
        setEntityType(producerEntityType(profile));
        setResumeFailed(false);
      })
      .catch(() => setResumeFailed(true));
  }, []);

  const resuming = step === 'verification' && entityType === null;
  useEffect(() => {
    if (resuming) loadEntityType();
  }, [resuming, loadEntityType]);

  const patch: PatchProducerForm = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const selectGroup = (group: ProducerAccountGroup) => {
    // Continue is reading the list for the group already picked: hold it.
    if (checkingRef.current) return;
    setRefusedTypeKey(null);
    // A type belongs to its group: a pick from another group is dropped.
    setForm((prev) => ({
      ...prev,
      group,
      accountTypeKey: activeAccountTypes(taxonomy, group).some((x) => x.key === prev.accountTypeKey)
        ? prev.accountTypeKey
        : null,
    }));
  };

  const selectType = (key: string) => {
    setTypeError(undefined);
    setRefusedTypeKey(null);
    patch('accountTypeKey', key);
  };

  /** Leave the group step: settle set 3 or set 2 first (contract §5.4). */
  const leaveGroupStep = async () => {
    if (!form.group || checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    try {
      const snapshot = await ensureProducerAccountTypesChecked();
      const nextMode = producerWizardMode(snapshot.support);
      // Not locked in while the list's support is unknown (a failed check):
      // the create looks again.
      setDecidedMode(settledProducerWizardMode(snapshot.support));
      const nextSteps = producerWizardSteps({
        mode: nextMode,
        typeChoice: accountTypeChoiceNeeded(snapshot.taxonomy, form.group),
      });
      setStep(nextProducerStep(nextSteps, 'group'));
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  };

  const goBack = () => {
    const previous = previousProducerStep(steps, step);
    if (previous) setStep(previous);
  };

  // Round 4 set 2: the account and its role exist before this wizard opens
  // and there is no account-type chooser behind it any more, so the first
  // step's way out is an explicit "Sign out" (as on /role), never a
  // back-swipe.
  const onSignOut = () => void signOutToWelcome(router);

  /** Leave the wizard: Create project, with the verification page over it for "Start". */
  const finish = (choice: ProducerOnboardingChoice) => {
    // Once: a second press (Start then Later, or a double tap) would stack
    // the landing twice.
    if (finishedRef.current) return;
    finishedRef.current = true;
    // Answered: a relaunch goes home, not back to this step.
    clearProducerOnboarding();
    const landing = producerOnboardingLanding(choice);
    router.replace(landing.replace as never);
    for (const route of landing.push) router.push(route as never);
  };

  /**
   * The type was refused: re-read the list and ask again where there is a
   * choice. With none, the refused key is never resent: the next create
   * leaves the type out and the server applies the group's default.
   */
  const onTypeRefused = async (refusedKey: string | null) => {
    setRefusedTypeKey(refusedKey);
    patch('accountTypeKey', null);
    await refreshProducerAccountTypes();
    const fresh = getProducerAccountTypes().taxonomy;
    const message = t('producerWizard.errors.accountTypeInvalid');
    if (form.group && accountTypeChoiceNeeded(fresh, form.group)) {
      setTypeError(message);
      setStep('type');
    } else {
      formErrors.setMessage(message);
    }
  };

  /** The create body for `bodyMode`, checked by the schema. */
  const parseCreate = (bodyMode: ProducerWizardMode, list: ProducerAccountTypeTaxonomyView) =>
    CreateProducerProfileInput.safeParse(
      buildCreateProducerProfile(form, { mode: bodyMode, taxonomy: list, refusedTypeKey }),
    );

  /** POST, treating "already exists" as the profile (a retried create). */
  const createOrRead = async (body: CreateProducerProfileInput) => {
    try {
      return await createProducerProfile(body);
    } catch (err) {
      // A create retried after its answer was lost: the profile is there.
      // Read it and carry on to the verification step, as on a success.
      if (!isProducerProfileExistsError(err)) throw err;
      return getOwnProducerProfile();
    }
  };

  const createProfile = async () => {
    if (submitting) return;
    if (!formErrors.validate()) return;
    setSubmitting(true);
    // The type in the body that went out: the one a refusal is about.
    let sentTypeKey: string | null = null;
    try {
      // Look at the list again: a 404 that came after the group step (or a
      // check that failed there) decides the body now, before anything is
      // saved.
      const fresh = await ensureProducerAccountTypesFresh();
      const createMode = producerCreateMode(decidedMode, fresh.support);
      if (createMode === 'legacy' && decidedMode !== 'legacy') setDecidedMode('legacy');
      if (
        createMode === 'current' &&
        form.group &&
        accountTypeMissing(fresh.taxonomy, form.group, form.accountTypeKey)
      ) {
        setStep('type');
        return;
      }
      const parsed = parseCreate(createMode, fresh.taxonomy);
      if (!parsed.success) {
        // The step's own checks cover the schema; anything left over is placed
        // under its field, or said once above the button.
        const { fields, orphans } = issuesToFieldErrors(parsed.error.issues, t, {
          fields: PRODUCER_PROFILE_FIELDS,
          aliases: PROFILE_ISSUE_ALIASES,
        });
        formErrors.showServerErrors({ fields, message: orphanMessage(orphans) });
        return;
      }
      sentTypeKey = parsed.data.accountTypeKey ?? null;
      // Before the profile: a taken number must be fixable on this step.
      try {
        await setPhone({ phone: phoneInputToE164(form.phone)! });
      } catch (err) {
        // A taken or refused number is the field's; a failed request is not
        // (it would block Continue until the number changed).
        const placed = phoneSaveErrorPlacement(err);
        if ('field' in placed) {
          formErrors.showServerErrors({ fields: { phone: t(placed.field) }, message: null });
        } else {
          toast.showError(t(placed.message));
        }
        return;
      }
      let profile;
      try {
        profile = await createOrRead(parsed.data);
      } catch (err) {
        // A set-2 server took the set-3 body for one without companyType:
        // send the set-2 body once (contract §5.4).
        const legacy = isCompanyTypeRequiredError(err) && createMode === 'current'
          ? parseCreate('legacy', fresh.taxonomy)
          : null;
        if (!legacy?.success) throw err;
        setDecidedMode('legacy');
        profile = await createOrRead(legacy.data);
      }
      // Remembered before the gate can see a profile: closing the app on
      // the next step must open on it again.
      if (userId) markProducerOnboardingPending(userId);
      markProfilePresent();
      setEntityType(producerEntityType(profile));
      setStep('verification');
      // The profile is saved either way; a logo that fails is added later.
      if (form.logoUri) {
        uploadProducerLogo(form.logoUri).catch(() =>
          toast.showError(t('producerWizard.errors.logoUpload')),
        );
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === PRODUCER_ERROR_CODES.AccountTypeInvalid) {
        const sent = err.params?.accountTypeKey;
        await onTypeRefused(typeof sent === 'string' ? sent : sentTypeKey);
        return;
      }
      // A refusal about the answers goes under them; anything else (no
      // reply, a server failure) is a result, so it stays a toast.
      const mapped =
        err instanceof ApiError
          ? serverErrorToFormErrors(err, t, {
              fields: PRODUCER_PROFILE_FIELDS,
              aliases: PROFILE_ISSUE_ALIASES,
            })
          : null;
      if (mapped) {
        formErrors.showServerErrors(mapped);
        return;
      }
      toast.showServerError(
        err instanceof ApiError ? err.message : t('producerWizard.errors.submit'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  // The group step is called "Type" when no type step follows it (set 2).
  const stepLabel = (item: ProducerOnboardingStep) =>
    t(item === 'group' && !steps.includes('type') ? STEP_LABEL_KEYS.type : STEP_LABEL_KEYS[item]);
  const typePicked = form.group
    ? resolveAccountTypeKey(taxonomy, form.group, form.accountTypeKey) !== undefined
    : false;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView edges={SCREEN_EDGES_ABOVE_BOTTOM_BAR} style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          {/* Wizard chrome: Sign out on the first step (nothing is behind
              it), Back on the type and profile steps, neither on
              verification (the profile is saved); one labelled step bar. */}
          <FunnelHeader
            onSignOut={step === 'group' ? onSignOut : undefined}
            onBack={step === 'type' || step === 'profile' ? goBack : undefined}
            steps={{
              label: t('producerWizard.steps.label'),
              value: stepIdx,
              items: steps.map(stepLabel),
            }}
          />

          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: space[4],
              paddingTop: space[5],
              paddingBottom: space[6],
            }}
          >
            {step === 'group' ? (
              <GroupStep form={form} groups={producerAccountGroupOrder(taxonomy)} onSelect={selectGroup} />
            ) : null}
            {step === 'type' ? (
              <TypeStep form={form} types={groupTypes} lang={lang} onSelect={selectType} error={typeError} />
            ) : null}
            {step === 'profile' ? (
              <ProfileStep
                form={form}
                patch={patch}
                formErrors={formErrors}
                contactPerson={contactPerson}
                extras={mode === 'current'}
              />
            ) : null}
            {step === 'verification' && entityType ? <VerificationStep entityType={entityType} /> : null}
            {resuming ? (
              <ResumeState
                failed={resumeFailed}
                onRetry={() => {
                  setResumeFailed(false);
                  loadEntityType();
                }}
              />
            ) : null}
          </ScrollView>

          <WizardActions
            step={step}
            formErrors={formErrors}
            canLeaveGroup={Boolean(form.group)}
            checking={checking}
            typePicked={typePicked}
            submitting={submitting}
            verificationReady={Boolean(entityType)}
            onLeaveGroup={() => void leaveGroupStep()}
            onLeaveType={() => setStep('profile')}
            onSubmitProfile={() => void createProfile()}
            onFinish={finish}
          />
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
