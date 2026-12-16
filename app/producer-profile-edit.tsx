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
  OptionRow,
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
  type FieldErrorMap,
} from '@/src/lib/form-errors';
import { LOCATION_PICK_MODES, toLocationValue } from '@/src/lib/location-search';
import { numericInput } from '@/src/lib/numeric-input';
import { getOwnProducerProfile, updateProducerProfile } from '@/src/lib/producer-client';
import { editableProducerGroups } from '@/src/lib/producer-onboarding-flow';
import { sentProducerEntityType } from '@/src/lib/producer-verification';
import { safeBack } from '@/src/lib/safe-back';
import { signOutToWelcome } from '@/src/lib/sign-out';
import { withProducerRoute } from '@/src/lib/route-guard';
import type { ProducerOwnView } from '@/src/shared/dto/producer';
import { UpdateProducerProfileInput } from '@/src/shared/dto/producer';
import {
  ProducerCompanyTypes,
  type ProducerCompanyType,
  type ProducerEntityType,
} from '@/src/shared/enums';
import { type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import { LocationField } from '@/src/screens/location/LocationField';
import { ProducerLogoRow } from '@/src/screens/producer/ProducerLogoRow';
import { FieldLabel } from '@/src/screens/profile-edit/EditSection';

// =============================================================================
// Edit company profile (R-26) — a form sheet: Cancel leading, Save trailing
// in the native header (modal grammar), every field flat on the canvas in
// one column. The logo changes here too; it saves on its own as soon as it
// uploads, like the talent gallery.
//
// Round 4 set 2: the group can change only within the account's entity type
// (company ↔ company). A company can't become an independent professional
// here, or the reverse: the verification documents differ and the server
// answers that change with 400 VALIDATION_FAILED. The other groups are not
// offered, and a line under the list says why.
// =============================================================================

interface FormState {
  companyName: string;
  companyType: ProducerCompanyType;
  governorate: EgyptGovernorate;
  city: string;
  website: string;
  /** Empty string = "did not say", which is not the same as a year. */
  foundedYear: string;
}

function fromProfile(p: ProducerOwnView): FormState {
  return {
    companyName: p.companyName,
    companyType: p.companyType,
    governorate: p.governorate as EgyptGovernorate,
    city: p.city,
    website: p.website ?? '',
    foundedYear: p.foundedYear !== null ? String(p.foundedYear) : '',
  };
}

/** The fields this form can flag, in screen order (round 4, F). */
const PRODUCER_EDIT_FIELDS = ['companyName', 'foundedYear', 'website', 'location'] as const;

type ProducerEditField = (typeof PRODUCER_EDIT_FIELDS)[number];

/** Where the update schema's paths sit on this form. */
const PRODUCER_EDIT_ALIASES: Readonly<Record<string, ProducerEditField>> = {
  city: 'location',
  governorate: 'location',
};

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
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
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
        setForm(fromProfile(profile));
        setEntityType(sentProducerEntityType(profile));
        setLogoUrl(profile.logoUrl);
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

  const patch = useMemo(() => {
    if (!form) return null;
    const website = form.website.trim();
    const founded = form.foundedYear.trim();
    const raw = {
      companyName: form.companyName.trim(),
      companyType: form.companyType,
      governorate: form.governorate,
      city: form.city.trim(),
      website: website.length > 0 ? website : undefined,
      // Cleared explicitly rather than omitted: a producer who deletes the
      // year means "I no longer want this shown", and omitting would leave
      // the old value in place.
      foundedYear: founded.length > 0 ? Number.parseInt(founded, 10) : null,
    };
    return UpdateProducerProfileInput.safeParse(raw);
  }, [form]);

  // Round 4 (F): each problem under its field — checked when the field is
  // left, all at once on Save (which stays tappable) — instead of toasts.
  const fieldErrors = ((): FieldErrorMap<ProducerEditField> => {
    if (!form) return {};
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
    if (form.city.trim().length < 1) out.location = t('profile.errors.cityRequired');
    return out;
  })();
  const formErrors = useFormErrors({
    order: PRODUCER_EDIT_FIELDS,
    errors: fieldErrors,
    values: form
      ? {
          companyName: form.companyName,
          foundedYear: form.foundedYear,
          website: form.website,
          location: form.city,
        }
      : undefined,
    scrollRef,
  });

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
      const mapped =
        err instanceof ApiError
          ? serverErrorToFormErrors(err, t, {
              fields: PRODUCER_EDIT_FIELDS,
              aliases: PRODUCER_EDIT_ALIASES,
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

  const isFreelance = form.companyType === ProducerCompanyTypes.FREELANCE;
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
            <ProducerLogoRow logoUrl={logoUrl} onChanged={(updated) => setLogoUrl(updated.logoUrl)} />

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

            {/* The group — single choice, within the account's entity type. */}
            <Stack gap={2}>
              <FieldLabel>{t('profile.editSections.role')}</FieldLabel>
              {editableProducerGroups(entityType).map((ct) => (
                <OptionRow
                  key={ct}
                  title={t(`producerWizard.role.options.${ct}.title`)}
                  subtitle={t(`producerWizard.role.options.${ct}.subtitle`)}
                  selected={form.companyType === ct}
                  onPress={() => setForm((p) => (p ? { ...p, companyType: ct } : p))}
                />
              ))}
              {/* Round 4 set 2: a group of the other entity type is not
                  offered (the server refuses the change); say why. */}
              {entityType ? (
                <Text variant="footnote" tone="secondary" style={{ paddingHorizontal: space[4] }}>
                  {t(`profile.producer.groupLocked.${entityType}`)}
                </Text>
              ) : null}
            </Stack>
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

export default withProducerRoute(ProducerProfileEditScreen);
