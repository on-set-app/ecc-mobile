import { useRouter } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import { PhoneField } from '@/src/components/PhoneField';
import {
  Button,
  FieldError,
  FormMessage,
  Input,
  Text,
  useToast,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { ApiError } from '@/src/lib/api';
import { setPhone } from '@/src/lib/auth-client';
import { phoneSaveErrorPlacement } from '@/src/lib/auth-error-codes';
import {
  issuesToFieldErrors,
  orphanMessage,
  serverErrorToFormErrors,
  type FieldErrorMap,
} from '@/src/lib/form-errors';
import { LOCATION_PICK_MODES } from '@/src/lib/location-search';
import { phoneInputToE164 } from '@/src/lib/phone-input';
import {
  accountTypeMissing,
  activeAccountTypes,
  producerAccountGroupOrder,
} from '@/src/lib/producer-account-types';
import { createProducerProfile, getOwnProducerProfile } from '@/src/lib/producer-client';
import { PRODUCER_ERROR_CODES } from '@/src/lib/producer-error-codes';
import {
  isCompanyTypeRequiredError,
  isProducerProfileExistsError,
  producerCreateMode,
  type ProducerWizardMode,
} from '@/src/lib/producer-onboarding-flow';
import {
  PRODUCER_PROFILE_FIELDS,
  asksContactPerson,
  buildCreateProducerProfile,
  producerProfileIssues,
  type ProducerProfileField,
} from '@/src/lib/producer-profile-form';
import { SETUP_DONE_ROUTE } from '@/src/lib/setup-flow';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { uploadProducerLogo } from '@/src/lib/upload-logo';
import { LocationField } from '@/src/screens/location/LocationField';
import { ProducerLogoRow } from '@/src/screens/producer/ProducerLogoRow';
import { FieldLabel } from '@/src/screens/profile-edit/EditSection';
import { SocialLinksEditor, type SocialRawMap } from '@/src/screens/profile-edit/SocialLinksEditor';
import { AccountTypeField } from '@/src/screens/setup/AccountTypeField';
import {
  INITIAL_PRODUCER_FORM,
  type PatchProducerForm,
  type ProducerSetupForm,
} from '@/src/screens/setup/producer-form';
import { SetupScreen } from '@/src/screens/setup/SetupParts';
import {
  CreateProducerProfileInput,
  PRODUCER_ABOUT_MAX,
  PRODUCER_CONTACT_NAME_MAX,
  PRODUCER_EDITABLE_SOCIAL_PLATFORMS,
  PRODUCER_JOB_TITLE_MAX,
} from '@/src/shared/dto/producer';
import { ProducerAccountGroups, type ProducerAccountGroup } from '@/src/shared/enums';
import type { ProducerAccountTypeTaxonomyView } from '@/src/shared/taxonomy/producer-account-types';
import {
  ensureProducerAccountTypesFresh,
  refreshProducerAccountTypes,
  useProducerAccountTypes,
} from '@/src/store/producer-account-types';
import { markProducerOnboardingPending } from '@/src/store/producer-onboarding';
import { markProfilePresent, useSession } from '@/src/store/session';

// =============================================================================
// Producer setup (the design's producerSetup, with the company details its
// companySetup draws): one form, then Account ready (/setup-done).
// -----------------------------------------------------------------------------
// The logo tile, Account type (the group, and its type where it has several:
// src/screens/setup/AccountTypeField), Company / professional name and
// Website; then the contact person and job title (organisations), mobile
// number, the account email and the country (both shown, not edited here),
// city, biography, social links and one portfolio link. Save checks every
// field (each error under its own field), saves the mobile number (a taken
// number must be fixable here), creates the profile (POST /producers/me)
// and uploads a picked logo once the profile exists.
//
// A server without the account-type list (404, contract §5.4) gets the
// set-2 body: `companyType`, none of the set-3 fields; the form hides what
// it would not take (contact person, biography, social links, portfolio).
// A set-2 server that refuses the set-3 body is sent the set-2 body once.
//
// ID verification is not part of the setup: Account ready says it can be
// done any time, and Settings > Verification and the Projects tab offer it.
// Every server gate stays (a project can't go live unverified); a screen
// that meets one leads to verification (src/lib/verification-gate.ts).
//
// The account and its role exist before this screen opens, so the way out
// is Sign out, as on Choose your account.
// =============================================================================

/** Where the create-profile schema's paths sit on the form. */
const PROFILE_ISSUE_ALIASES: Readonly<Record<string, ProducerProfileField>> = {
  governorate: 'location',
  city: 'location',
  accountGroup: 'accountType',
  accountTypeKey: 'accountType',
  companyType: 'accountType',
  portfolioLinks: 'portfolioLink',
};

/** The longest company or trading name the server takes. */
const COMPANY_NAME_MAX = 120;

export default function ProducerOnboardingScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const userId = session.status === 'signed-in' ? session.pair.user.id : null;
  const email = session.status === 'signed-in' ? (session.pair.user.email ?? '') : '';

  const accountTypes = useProducerAccountTypes({ refreshIfStale: true });
  const taxonomy = accountTypes.taxonomy;
  // Set 2 once a create had to fall back to it; never upgraded afterwards.
  const [settledMode, setSettledMode] = useState<ProducerWizardMode | null>(null);
  const mode = producerCreateMode(settledMode, accountTypes.support);
  const [form, setForm] = useState<ProducerSetupForm>(INITIAL_PRODUCER_FORM);
  const [submitting, setSubmitting] = useState(false);
  // A type the server refused; never resent (see onTypeRefused).
  const [refusedTypeKey, setRefusedTypeKey] = useState<string | null>(null);
  const finishedRef = useRef(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const contactPerson = asksContactPerson(mode, taxonomy, form.group);
  const extras = mode === 'current';
  const isIndividual = form.group === ProducerAccountGroups.INDEPENDENT;

  // Round 4 (F): every problem is said under its field — checked when the
  // field is left, all of them on Save (A-14).
  const errors = useMemo(() => {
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
    errors,
    values: {
      accountType: `${form.group ?? ''}:${form.accountTypeKey ?? ''}`,
      companyName: form.companyName,
      website: form.website,
      contactName: form.contactName,
      jobTitle: form.jobTitle,
      phone: form.phone,
      location: form.city,
      about: form.about,
      socialLinks: form.socialRaw,
      portfolioLink: form.portfolioLink,
    },
    scrollRef,
  });

  const patch: PatchProducerForm = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const pickAccountType = (group: ProducerAccountGroup, typeKey: string | null) => {
    setRefusedTypeKey(null);
    setForm((prev) => ({ ...prev, group, accountTypeKey: typeKey }));
  };

  /**
   * The type was refused (archived meanwhile): re-read the list and ask
   * again under the field. The refused key is never resent: with no other
   * choice the next create leaves it out and the server applies the
   * group's default.
   */
  const onTypeRefused = async (refusedKey: string | null) => {
    setRefusedTypeKey(refusedKey);
    patch('accountTypeKey', null);
    await refreshProducerAccountTypes();
    formErrors.showServerErrors({
      fields: { accountType: t('producerWizard.errors.accountTypeInvalid') },
      message: null,
    });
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
      if (!isProducerProfileExistsError(err)) throw err;
      return getOwnProducerProfile();
    }
  };

  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    router.replace(SETUP_DONE_ROUTE as never);
  };

  const save = async () => {
    if (submitting) return;
    if (!formErrors.validate()) return;
    setSubmitting(true);
    // The type in the body that went out: the one a refusal is about.
    let sentTypeKey: string | null = null;
    try {
      // Look at the list again: a 404 since the screen opened decides the
      // body now, before anything is saved.
      const fresh = await ensureProducerAccountTypesFresh();
      const createMode = producerCreateMode(settledMode, fresh.support);
      if (createMode === 'legacy' && settledMode !== 'legacy') setSettledMode('legacy');
      if (
        createMode === 'current' &&
        form.group &&
        accountTypeMissing(fresh.taxonomy, form.group, form.accountTypeKey)
      ) {
        formErrors.showServerErrors({
          fields: { accountType: t('setup.producer.errors.accountType') },
          message: null,
        });
        return;
      }
      const parsed = parseCreate(createMode, fresh.taxonomy);
      if (!parsed.success) {
        // The form's own checks cover the schema; anything left over is
        // placed under its field, or said once above Save.
        const { fields, orphans } = issuesToFieldErrors(parsed.error.issues, t, {
          fields: PRODUCER_PROFILE_FIELDS,
          aliases: PROFILE_ISSUE_ALIASES,
        });
        formErrors.showServerErrors({ fields, message: orphanMessage(orphans) });
        return;
      }
      sentTypeKey = parsed.data.accountTypeKey ?? null;
      // Before the profile: a taken number must be fixable on this form.
      try {
        await setPhone({ phone: phoneInputToE164(form.phone)! });
      } catch (err) {
        // A taken or refused number is the field's; a failed request is not
        // (it would block Save until the number changed).
        const placed = phoneSaveErrorPlacement(err);
        if ('field' in placed) {
          formErrors.showServerErrors({ fields: { phone: t(placed.field) }, message: null });
        } else {
          toast.showError(t(placed.message));
        }
        return;
      }
      try {
        await createOrRead(parsed.data);
      } catch (err) {
        // A set-2 server took the set-3 body for one without companyType:
        // send the set-2 body once (contract §5.4).
        const legacy =
          isCompanyTypeRequiredError(err) && createMode === 'current'
            ? parseCreate('legacy', fresh.taxonomy)
            : null;
        if (!legacy?.success) throw err;
        setSettledMode('legacy');
        await createOrRead(legacy.data);
      }
      // Remembered before the gate can see a profile: closing the app now
      // opens on Account ready again.
      if (userId) markProducerOnboardingPending(userId);
      markProfilePresent();
      // The profile is saved either way; a logo that fails is added later.
      if (form.logoUri) {
        uploadProducerLogo(form.logoUri).catch(() =>
          toast.showError(t('producerWizard.errors.logoUpload')),
        );
      }
      finish();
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
      toast.showServerError(err instanceof ApiError ? err.message : t('producerWizard.errors.submit'));
    } finally {
      setSubmitting(false);
    }
  };

  const socialError = formErrors.errorFor('socialLinks');

  return (
    <SetupScreen
      title={t('setup.producer.title')}
      scrollRef={scrollRef}
      actions={
        <Button
          variant="secondary"
          size="sm"
          label={t('common.signOut')}
          onPress={() => void signOutToWelcome(router)}
        />
      }
    >
      {/* The company mark: uploaded once the profile exists. */}
      <ProducerLogoRow
        name={form.companyName}
        logoUrl={null}
        deferred={{ uri: form.logoUri, onChange: (uri) => patch('logoUri', uri) }}
      />

      <AccountTypeField
        taxonomy={taxonomy}
        groups={producerAccountGroupOrder(taxonomy)}
        lang={lang}
        group={form.group}
        accountTypeKey={
          form.group && activeAccountTypes(taxonomy, form.group).length > 1 ? form.accountTypeKey : null
        }
        onPick={pickAccountType}
        error={formErrors.errorFor('accountType')}
        fieldRef={formErrors.fieldRef('accountType')}
        disabled={submitting}
      />

      <Input
        // The end-to-end flows find these fields by id: each label reads the
        // same as its control, and this one changes with the type (e2e/README.md).
        testID="setup-company-name"
        label={isIndividual ? t('producerWizard.identity.freelanceName') : t('setup.producer.companyName')}
        value={form.companyName}
        onChangeText={(v) => patch('companyName', v)}
        ref={formErrors.inputRef('companyName')}
        onBlur={() => formErrors.blur('companyName')}
        maxLength={COMPANY_NAME_MAX}
        autoCapitalize="words"
        error={formErrors.errorFor('companyName')}
      />

      <Input
        label={t('setup.producer.website')}
        placeholder={t('producerWizard.presence.websitePlaceholder')}
        value={form.website}
        onChangeText={(v) => patch('website', v)}
        ref={formErrors.inputRef('website')}
        onBlur={() => formErrors.blur('website')}
        autoCapitalize="none"
        keyboardType="url"
        error={formErrors.errorFor('website')}
      />

      {contactPerson ? (
        <>
          <Input
            label={t('producerWizard.contact.name')}
            value={form.contactName}
            onChangeText={(v) => patch('contactName', v)}
            ref={formErrors.inputRef('contactName')}
            onBlur={() => formErrors.blur('contactName')}
            maxLength={PRODUCER_CONTACT_NAME_MAX}
            autoCapitalize="words"
            textContentType="name"
            error={formErrors.errorFor('contactName')}
          />
          <Input
            label={t('producerWizard.contact.jobTitle')}
            value={form.jobTitle}
            onChangeText={(v) => patch('jobTitle', v)}
            ref={formErrors.inputRef('jobTitle')}
            onBlur={() => formErrors.blur('jobTitle')}
            maxLength={PRODUCER_JOB_TITLE_MAX}
            textContentType="jobTitle"
            helper={t('producerWizard.contact.helper')}
            error={formErrors.errorFor('jobTitle')}
          />
        </>
      ) : null}

      <PhoneField
        ref={formErrors.inputRef('phone')}
        value={form.phone}
        onChange={(digits) => patch('phone', digits)}
        onBlur={() => formErrors.blur('phone')}
        error={formErrors.errorFor('phone')}
      />

      {/* The account's own email and country: shown, changed elsewhere. */}
      <Input label={t('setup.producer.email')} value={email} disabled autoCapitalize="none" />
      <Input label={t('setup.producer.country')} value={t('setup.producer.egypt')} disabled />

      <View ref={formErrors.fieldRef('location')} collapsable={false}>
        <LocationField
          mode={LOCATION_PICK_MODES.CITY}
          label={t('setup.producer.city')}
          value={form.governorate ? { governorate: form.governorate, city: form.city } : null}
          onChange={(picked) =>
            setForm((prev) => ({ ...prev, governorate: picked.governorate, city: picked.city }))
          }
          error={formErrors.errorFor('location')}
          testID="setup-location"
        />
      </View>

      {extras ? (
        <>
          <View style={{ gap: space[1] }}>
            <Input
              label={t('setup.producer.biography')}
              value={form.about}
              onChangeText={(v) => patch('about', v.slice(0, PRODUCER_ABOUT_MAX))}
              ref={formErrors.inputRef('about')}
              onBlur={() => formErrors.blur('about')}
              multiline
              maxLength={PRODUCER_ABOUT_MAX}
              error={formErrors.errorFor('about')}
            />
            <Text variant="footnote" tone="tertiary" align="end" tabular>
              {t('wizard.bio.counter', { current: form.about.length, max: PRODUCER_ABOUT_MAX })}
            </Text>
          </View>

          <View ref={formErrors.fieldRef('socialLinks')} collapsable={false} style={{ gap: space[2] }}>
            <FieldLabel>{t('setup.producer.social')}</FieldLabel>
            <SocialLinksEditor
              value={form.socialRaw as SocialRawMap}
              onChange={(next) => patch('socialRaw', next)}
              platforms={PRODUCER_EDITABLE_SOCIAL_PLATFORMS}
              note={t('producerWizard.social.note')}
            />
            {socialError ? <FieldError ref={formErrors.errorRef('socialLinks')} message={socialError} /> : null}
          </View>

          <Input
            label={t('setup.producer.portfolio')}
            placeholder={t('setup.producer.portfolioPlaceholder')}
            value={form.portfolioLink}
            onChangeText={(v) => patch('portfolioLink', v)}
            ref={formErrors.inputRef('portfolioLink')}
            onBlur={() => formErrors.blur('portfolioLink')}
            autoCapitalize="none"
            keyboardType="url"
            error={formErrors.errorFor('portfolioLink')}
          />
        </>
      ) : null}

      <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
      <Button
        label={t('setup.producer.save')}
        variant="primary"
        size="lg"
        fullWidth
        loading={submitting}
        onPress={() => void save()}
      />
    </SetupScreen>
  );
}
