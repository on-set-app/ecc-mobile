import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';

import {
  Button,
  FormMessage,
  Input,
  SheetHeader,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  issuesToFieldErrors,
  orphanMessage,
  serverErrorToFormErrors,
  type CodeCopy,
  type FieldErrorMap,
} from '@/src/lib/form-errors';
import { LOCATION_PICK_MODES, toLocationValue } from '@/src/lib/location-search';
import { numericInput } from '@/src/lib/numeric-input';
import { getOwnProducerProfile, updateProducerProfile } from '@/src/lib/producer-client';
import { PRODUCER_ERROR_CODES } from '@/src/lib/producer-error-codes';
import type { ProducerWizardMode } from '@/src/lib/producer-onboarding-flow';
import {
  invalidProducerSocialPlatforms,
  isOptionalWebsiteValid,
  lengthOutside,
} from '@/src/lib/producer-profile-form';
import {
  buildProducerUpdate,
  editAccountTypeMissing,
  editAsksContactPerson,
  editRequiresContactPerson,
  producerEditDraftOf,
  withEditGroup,
  type ProducerEditDraft,
} from '@/src/lib/producer-profile-update';
import { sentProducerEntityType } from '@/src/lib/producer-verification';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { withProducerRoute } from '@/src/lib/route-guard';
import {
  PRODUCER_CONTACT_NAME_MAX,
  PRODUCER_CONTACT_NAME_MIN,
  PRODUCER_JOB_TITLE_MAX,
  PRODUCER_JOB_TITLE_MIN,
  UpdateProducerProfileInput,
} from '@/src/shared/dto/producer';
import {
  ProducerAccountGroups,
  ProducerCompanyTypes,
  producerAccountGroupForCompanyType,
  type ProducerAccountGroup,
  type ProducerEntityType,
} from '@/src/shared/enums';
import { refreshProducerAccountTypes, useProducerAccountTypes } from '@/src/store/producer-account-types';
import { LocationField } from '@/src/screens/location/LocationField';
import {
  AboutAndSocialInputs,
  AccountGroupAndType,
  ContactPersonInputs,
  LegacyGroupPicker,
  PRODUCER_EDIT_FIELDS,
  type ProducerEditField,
} from '@/src/screens/producer/ProducerAccountFields';
import { ProducerLogoRow } from '@/src/screens/producer/ProducerLogoRow';
import {
  CountryField,
  PortfolioLinksInputs,
  ProducerPhoneRow,
} from '@/src/screens/producer/ProducerPresenceFields';

// =============================================================================
// Edit company profile (R-26) — a form sheet: Cancel leading, Save trailing
// in the native header (modal grammar), every field flat on the canvas in
// one column. The logo changes here too; it saves on its own as soon as it
// uploads, like the talent gallery.
//
// Round 4 set 3 (contract §5.1/§5.2): the contact person (organisations),
// about, social links, and the account group and type. The group is locked
// once the producer is verified (src/screens/producer/ProducerAccountFields).
// The body is src/lib/producer-profile-update.
//
// A server from before set 3 (its profile has no `accountGroup`) gets the
// set-2 form: the group can change only within the account's entity type
// (company ↔ company), because that server refuses the change with 400
// VALIDATION_FAILED; a line under the list says why.
//
// UX phase B3b: an https website (one stored before the rule is kept until
// changed), and where the server has them the country, up to five portfolio
// links and the sign-in phone, read-only.
// =============================================================================

type FormState = ProducerEditDraft;

/** Where the update schema's paths sit on this form. */
const PRODUCER_EDIT_ALIASES: Readonly<Record<string, ProducerEditField>> = {
  city: 'location',
  governorate: 'location',
  accountGroup: 'accountType',
  accountTypeKey: 'accountType',
};

/** Refusals this form says in its own words. */
const PRODUCER_EDIT_CODES = {
  [PRODUCER_ERROR_CODES.AccountTypeInvalid]: {
    field: 'accountType',
    copyKey: 'producerWizard.errors.accountTypeInvalid',
  },
} as const satisfies Readonly<Record<string, CodeCopy<ProducerEditField>>>;

const COMPANY_NAME_MIN = 2;

function ProducerProfileEditScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  // The profile as loaded: what "changed" is measured against.
  const [original, setOriginal] = useState<FormState | null>(null);
  // Set 3 server (its profile carries accountGroup) or set 2.
  const [mode, setMode] = useState<ProducerWizardMode>('current');
  const [verified, setVerified] = useState(false);
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [phone, setPhone] = useState<string | null>(null);
  const { taxonomy } = useProducerAccountTypes({ refreshIfStale: true });
  // Company or individual: fixed for the account, it limits the groups below.
  // Null when the server sent none (an old server): no group is held back.
  const [entityType, setEntityType] = useState<ProducerEntityType | null>(null);
  const toast = useToast();
  const scrollRef = useRef<ScrollViewInstance>(null);

  // The fetch lives in the effect and only sets state once it settles, so
  // the effect never sets state synchronously; a stale reply after unmount
  // (or a language switch) is dropped.
  useEffect(() => {
    let active = true;
    getOwnProducerProfile()
      .then((profile) => {
        if (!active) return;
        const draft = producerEditDraftOf(profile);
        setForm(draft);
        setOriginal(draft);
        setMode(profile.accountGroup !== undefined ? 'current' : 'legacy');
        setVerified(profile.verified);
        setEntityType(sentProducerEntityType(profile));
        setLogoUrl(profile.logoUrl);
        setPhone(profile.phone ?? null);
        setLoadError(null);
        setLoading(false);
      })
      .catch(async (err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          await signOutToWelcome(router);
          return;
        }
        setLoadError(apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }));
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [router, t]);

  const contactPerson = form ? editAsksContactPerson(mode, taxonomy, form.group) : false;
  const contactRequired =
    form && original ? editRequiresContactPerson(form, original, { mode, taxonomy }) : false;

  const patch = useMemo(() => {
    if (!form || !original) return null;
    return UpdateProducerProfileInput.safeParse(buildProducerUpdate(form, original, { mode, taxonomy }));
  }, [form, original, mode, taxonomy]);

  // Round 4 (F): each problem under its field — checked when the field is
  // left, all at once on Save (which stays tappable) — instead of toasts.
  const fieldErrors = ((): FieldErrorMap<ProducerEditField> => {
    if (!form || !original) return {};
    const out: FieldErrorMap<ProducerEditField> = {};
    if (patch && !patch.success) {
      Object.assign(
        out,
        issuesToFieldErrors(patch.error.issues, t, {
          fields: PRODUCER_EDIT_FIELDS,
          aliases: PRODUCER_EDIT_ALIASES,
        }).fields,
      );
    }
    if (form.companyName.trim().length < COMPANY_NAME_MIN) {
      out.companyName = t('profile.errors.companyNameRequired');
    }
    if (contactRequired) {
      if (lengthOutside(form.contactName, PRODUCER_CONTACT_NAME_MIN, PRODUCER_CONTACT_NAME_MAX)) {
        out.contactName = t('producerWizard.errors.contactName');
      }
      if (lengthOutside(form.jobTitle, PRODUCER_JOB_TITLE_MIN, PRODUCER_JOB_TITLE_MAX)) {
        out.jobTitle = t('producerWizard.errors.jobTitle');
      }
    }
    if (form.city.trim().length < 1) out.location = t('profile.errors.cityRequired');
    // A website stored before the https rule may stay as it is.
    if (form.website.trim() !== original.website.trim() && !isOptionalWebsiteValid(form.website)) {
      out.website = t('producerWizard.errors.website');
    }
    if (!form.portfolioLinks.every(isOptionalWebsiteValid)) {
      out.portfolioLinks = t('producerWizard.errors.portfolioLinks');
    }
    if (mode === 'current') {
      if (invalidProducerSocialPlatforms(form.socialRaw).length > 0) {
        out.socialLinks = t('producerWizard.errors.socialLinks');
      }
      if (editAccountTypeMissing(form, original, taxonomy)) {
        out.accountType = t('producerWizard.errors.accountType');
      }
    }
    return out;
  })();
  const formErrors = useFormErrors({
    order: PRODUCER_EDIT_FIELDS,
    errors: fieldErrors,
    values: form
      ? {
          companyName: form.companyName,
          contactName: form.contactName,
          jobTitle: form.jobTitle,
          foundedYear: form.foundedYear,
          website: form.website,
          portfolioLinks: form.portfolioLinks,
          location: form.city,
          about: form.about,
          socialLinks: form.socialRaw,
          accountType: `${form.group}:${form.accountTypeKey ?? ''}`,
        }
      : undefined,
    scrollRef,
  });

  const update = (next: Partial<FormState>) => setForm((p) => (p ? { ...p, ...next } : p));

  /** A group change drops a type that isn't in the new group; the original group gets its type back. */
  const pickGroup = (group: ProducerAccountGroup) =>
    setForm((p) => (p && original ? withEditGroup(p, original, group, taxonomy) : p));

  const onSave = async () => {
    if (saving) return;
    if (!form) return;
    if (!formErrors.validate()) return;
    if (patch && !patch.success) {
      const { orphans } = issuesToFieldErrors(patch.error.issues, t, {
        fields: PRODUCER_EDIT_FIELDS,
        aliases: PRODUCER_EDIT_ALIASES,
      });
      formErrors.setMessage(orphanMessage(orphans));
      return;
    }
    if (!patch || !patch.success) return; // tsc narrowing
    setSaving(true);
    try {
      await updateProducerProfile(patch.data);
      toast.showSuccess(
        t('profile.saveSuccess', { defaultValue: 'Profile saved.' }),
      );
      safeBack(router, '/(tabs)');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await signOutToWelcome(router);
        return;
      }
      if (err instanceof ApiError && err.code === PRODUCER_ERROR_CODES.AccountTypeInvalid) {
        // The list moved on: read it again so the choices are current.
        void refreshProducerAccountTypes();
      }
      const mapped =
        err instanceof ApiError
          ? serverErrorToFormErrors(err, t, {
              fields: PRODUCER_EDIT_FIELDS,
              aliases: PRODUCER_EDIT_ALIASES,
              codes: PRODUCER_EDIT_CODES,
            })
          : null;
      if (mapped) {
        formErrors.showServerErrors(mapped);
        return;
      }
      toast.showServerError(
        err instanceof ApiError ? err.message : t('profile.errors.save'),
      );
    } finally {
      setSaving(false);
    }
  };

  const cancelAction = { label: t('common.cancel'), onPress: () => safeBack(router, '/(tabs)') };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <SheetHeader title={t('profile.editTitle')} leftAction={cancelAction} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (loadError || !form) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <SheetHeader title={t('profile.editTitle')} leftAction={cancelAction} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="headline" align="center">
              {t('profile.errors.title')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {loadError}
            </Text>
            <Button label={t('common.back')} variant="secondary" size="md" onPress={() => safeBack(router, '/(tabs)')} />
          </Stack>
        </View>
      </View>
    );
  }

  const isFreelance =
    mode === 'current'
      ? form.group === ProducerAccountGroups.INDEPENDENT
      : form.companyType === ProducerCompanyTypes.FREELANCE;
  const nameLabel = isFreelance
    ? t('producerWizard.identity.freelanceName')
    : t('producerWizard.identity.companyName');

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Save stays tappable while not saving — onSave marks the reasons under their fields. */}
      <SheetHeader
        title={t('profile.editTitle')}
        leftAction={cancelAction}
        rightAction={{
          label: t('profile.saveShort'),
          emphasized: true,
          disabled: saving,
          onPress: () => void onSave(),
        }}
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
      >
        <ScrollView
          ref={scrollRef}
          contentInsetAdjustmentBehavior="automatic"
          contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[16] }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={6}>
            {/* A refusal tied to no field, under the Save it answers. */}
            <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
            {/* The Account tab re-reads the profile on focus, so the new
                logo shows there as soon as this sheet closes. */}
            <ProducerLogoRow name={form.companyName} logoUrl={logoUrl} onChanged={(updated) => setLogoUrl(updated.logoUrl)} />

            <Stack gap={4}>
              <Input
                label={nameLabel}
                value={form.companyName}
                onChangeText={(v) => setForm((p) => (p ? { ...p, companyName: v } : p))}
                ref={formErrors.inputRef('companyName')}
                onBlur={() => formErrors.blur('companyName')}
                error={formErrors.errorFor('companyName')}
                maxLength={120}
                autoCapitalize="words"
              />
              {contactPerson ? (
                <ContactPersonInputs
                  contactName={form.contactName}
                  jobTitle={form.jobTitle}
                  onChange={update}
                  formErrors={formErrors}
                />
              ) : null}
              <Input
                label={t('profile.producer.foundedYearLabel')}
                value={form.foundedYear}
                onChangeText={(v) =>
                  setForm((p) =>
                    p ? { ...p, foundedYear: numericInput(v, 4) } : p,
                  )
                }
                keyboardType="numeric"
                ref={formErrors.inputRef('foundedYear')}
                onBlur={() => formErrors.blur('foundedYear')}
                error={formErrors.errorFor('foundedYear')}
                placeholder={t('profile.producer.foundedYearPlaceholder')}
                helper={t('profile.producer.foundedYearHelper')}
              />
              <Input
                label={t('producerWizard.presence.website')}
                value={form.website}
                onChangeText={(v) => setForm((p) => (p ? { ...p, website: v } : p))}
                ref={formErrors.inputRef('website')}
                onBlur={() => formErrors.blur('website')}
                error={formErrors.errorFor('website')}
                placeholder={t('producerWizard.presence.websitePlaceholder')}
                autoCapitalize="none"
                keyboardType="url"
              />
            </Stack>

            {form.country !== null ? (
              <>
                <PortfolioLinksInputs
                  links={form.portfolioLinks}
                  onChange={(portfolioLinks) => update({ portfolioLinks })}
                  formErrors={formErrors}
                />
                <CountryField value={form.country} onChange={(country) => update({ country })} />
              </>
            ) : null}

            {/* Round 2 (decision 5): governorate, then city, in one sheet. */}
            <View ref={formErrors.fieldRef('location')} collapsable={false}>
              <LocationField
                mode={LOCATION_PICK_MODES.CITY}
                label={t('producerWizard.profile.location')}
                value={toLocationValue(form.governorate, form.city)}
                onChange={(picked) =>
                  setForm((p) =>
                    p ? { ...p, governorate: picked.governorate, city: picked.city ?? '' } : p,
                  )
                }
                error={formErrors.errorFor('location')}
              />
            </View>

            {phone ? <ProducerPhoneRow phone={phone} /> : null}

            {mode === 'current' ? (
              <>
                <AboutAndSocialInputs
                  about={form.about}
                  socialRaw={form.socialRaw}
                  onAbout={(about) => update({ about })}
                  onSocial={(socialRaw) => update({ socialRaw })}
                  formErrors={formErrors}
                />
                <AccountGroupAndType
                  taxonomy={taxonomy}
                  lang={lang}
                  group={form.group}
                  originalGroup={original?.group ?? form.group}
                  accountTypeKey={form.accountTypeKey}
                  verified={verified}
                  onGroup={pickGroup}
                  onType={(accountTypeKey) => update({ accountTypeKey })}
                  formErrors={formErrors}
                />
              </>
            ) : (
              <LegacyGroupPicker
                entityType={entityType}
                companyType={form.companyType}
                onPick={(ct) =>
                  update({ companyType: ct, group: producerAccountGroupForCompanyType(ct) })
                }
              />
            )}
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export default withProducerRoute(ProducerProfileEditScreen);
