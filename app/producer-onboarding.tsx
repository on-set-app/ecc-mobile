import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import FunnelHeader from '@/src/components/FunnelHeader';
import {
  Button,
  Chip,
  Input,
  ListGroup,
  ListRow,
  OptionRow,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { PhoneField } from '@/src/components/PhoneField';
import { ApiError } from '@/src/lib/api';
import { setPhone } from '@/src/lib/auth-client';
import { AUTH_ERROR_CODES, isAuthError } from '@/src/lib/auth-error-codes';
import { cityLabel, governorateLabel, locationLabel } from '@/src/lib/location-labels';
import { phoneInputToE164 } from '@/src/lib/phone-input';
import { createProducerProfile } from '@/src/lib/producer-client';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import { CreateProducerProfileInput } from '@/src/shared/dto/producer';
import {
  ProducerCompanyTypeValues,
  ProducerCompanyTypes,
  type ProducerCompanyType,
} from '@/src/shared/enums';
import {
  EgyptGovernorates,
  MajorCities,
  type EgyptGovernorate,
} from '@/src/shared/taxonomy/egypt';
import { markProfilePresent } from '@/src/store/session';

// Three slim steps — was five. Identity + Location + Website collapse into
// one "profile" step (related fields, single intent: "tell us about you").
// The mobile number joined it on 2026-11-02 when login moved to email: a
// contact detail, saved via PUT /me/phone, never marked verified.
const STEPS = ['role', 'profile', 'review'] as const;
type Step = (typeof STEPS)[number];

// Most Egyptian production activity is in these four governorates.
const POPULAR_GOVERNORATES: readonly EgyptGovernorate[] = [
  'Cairo',
  'Giza',
  'Alexandria',
  'Qalyubia',
];

interface FormState {
  companyType: ProducerCompanyType | null;
  companyName: string;
  governorate: EgyptGovernorate | null;
  city: string | null;
  website: string;
  /** Digits typed after the "+20 " prefix. */
  phone: string;
}

/** Profile-step problems, each shown under its own field. */
interface ProfileErrors {
  companyName?: string;
  location?: string;
  website?: string;
  phone?: string;
}

/** Which error a form edit clears. */
const FIELD_FOR_KEY: Partial<Record<keyof FormState, keyof ProfileErrors>> = {
  companyName: 'companyName',
  governorate: 'location',
  city: 'location',
  website: 'website',
  phone: 'phone',
};

const INITIAL_FORM: FormState = {
  companyType: null,
  companyName: '',
  governorate: null,
  city: null,
  website: '',
  phone: '',
};

export default function ProducerOnboardingScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  const [stepIdx, setStepIdx] = useState(0);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const toast = useToast();

  const step: Step = STEPS[stepIdx];

  const patch = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    const field = FIELD_FOR_KEY[key];
    if (field) setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  /**
   * Every problem on the profile step, keyed by the field it belongs to —
   * shown under that field, all at once (A-14: errors under the field, not
   * toasts). The type step needs no message: Continue is disabled until a
   * type is picked.
   */
  const validateProfile = (): ProfileErrors => {
    const next: ProfileErrors = {};
    if (form.companyName.trim().length < 2) next.companyName = t('producerWizard.errors.companyName');
    if (!form.governorate || !form.city) next.location = t('producerWizard.errors.location');
    if (phoneInputToE164(form.phone) === null) next.phone = t('validation.phone.invalidFormat');
    if (form.website.trim().length > 0) {
      try {
        new URL(form.website.trim());
      } catch {
        next.website = t('producerWizard.errors.website');
      }
    }
    return next;
  };

  const goNext = () => {
    if (step === 'role' && !form.companyType) return;
    if (step === 'profile') {
      const found = validateProfile();
      setErrors(found);
      if (Object.keys(found).length > 0) return;
    }
    if (stepIdx < STEPS.length - 1) setStepIdx(stepIdx + 1);
  };

  const goBack = () => {
    if (stepIdx > 0) {
      setStepIdx(stepIdx - 1);
      return;
    }
    // Phase 3: back out of the wizard to the account-type chooser WITHOUT
    // signing out — a back-swipe must never destroy an authenticated
    // session (the old exit did clearSession + /role-splash).
    router.replace('/welcome' as never);
  };

  const submit = async () => {
    if (submitting) return;
    const website = form.website.trim();
    const payload = {
      companyName: form.companyName.trim(),
      companyType: form.companyType!,
      governorate: form.governorate!,
      city: form.city!,
      website: website.length > 0 ? website : undefined,
    };
    const parsed = CreateProducerProfileInput.safeParse(payload);
    if (!parsed.success) {
      toast.showErrors(formatZodIssues(parsed.error.issues, t));
      return;
    }
    setSubmitting(true);
    try {
      // Before the profile: a taken number must be fixable in this wizard.
      try {
        await setPhone({ phone: phoneInputToE164(form.phone)! });
      } catch (err) {
        const message = isAuthError(err, AUTH_ERROR_CODES.PhoneInUse)
          ? t('auth.phoneInUse')
          : t('auth.phoneSaveFailed');
        // Back to the step that owns the field, with the reason under it.
        setErrors({ phone: message });
        setStepIdx(STEPS.indexOf('profile'));
        return;
      }
      await createProducerProfile(parsed.data);
      markProfilePresent();
      // Q2.11 (P-15): a brand-new casting director wants to post a call, not
      // to admire their own profile. The Me tab was where the generic
      // post-signup redirect happened to land.
      router.replace('/(tabs)/projects' as never);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PRODUCER_PROFILE_EXISTS') {
        // Returning user with profile somehow ended up here. Mark present
        // and route home — the form they're staring at would 409 on every
        // submit otherwise.
        markProfilePresent();
        router.replace('/(tabs)');
        return;
      }
      toast.showServerError(
        err instanceof ApiError ? err.message : t('producerWizard.errors.submit'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  const isLast = step === 'review';

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={{ flex: 1 }}
        >
          {/* Wizard chrome: Cancel on the first step (it leaves the wizard,
              keeping the session), Back after; one labelled step bar. */}
          <FunnelHeader
            onCancel={stepIdx === 0 ? goBack : undefined}
            onBack={stepIdx > 0 ? goBack : undefined}
            steps={{
              label: t('producerWizard.steps.label'),
              value: stepIdx,
              items: [
                t('producerWizard.steps.type'),
                t('producerWizard.steps.about'),
                t('producerWizard.steps.check'),
              ],
            }}
          />

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              paddingHorizontal: space[4],
              paddingTop: space[5],
              paddingBottom: space[6],
            }}
          >
            {step === 'role' ? <RoleStep form={form} patch={patch} /> : null}
            {step === 'profile' ? (
              <ProfileStep form={form} patch={patch} errors={errors} />
            ) : null}
            {step === 'review' ? (
              <ReviewStep
                form={form}
                onEdit={(target) => setStepIdx(STEPS.indexOf(target))}
              />
            ) : null}
          </ScrollView>

          <View style={{ paddingHorizontal: space[4], paddingBottom: space[4], paddingTop: space[3] }}>
            <Button
              label={isLast ? t('producerWizard.review.submit') : t('common.continue')}
              variant="primary"
              size="lg"
              fullWidth
              loading={submitting}
              disabled={step === 'role' && !form.companyType}
              onPress={isLast ? submit : goNext}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

type PatchFn = <K extends keyof FormState>(key: K, value: FormState[K]) => void;

// Step header — the same title1 + callout hierarchy as the talent wizard.
function StepHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <Stack gap={1}>
      <Text variant="title1" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="callout" tone="secondary">
        {subtitle}
      </Text>
    </Stack>
  );
}

// =============================================================================
// Step 1 — Role: pick the producer archetype.
// =============================================================================
function RoleStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  return (
    <Stack gap={6}>
      <StepHeader title={t('producerWizard.role.title')} subtitle={t('producerWizard.role.subtitle')} />
      <Stack gap={3}>
        {ProducerCompanyTypeValues.map((ct) => (
          <OptionRow
            key={ct}
            title={t(`producerWizard.role.options.${ct}.title`)}
            subtitle={t(`producerWizard.role.options.${ct}.subtitle`)}
            selected={form.companyType === ct}
            onPress={() => patch('companyType', ct)}
          />
        ))}
      </Stack>
    </Stack>
  );
}

// =============================================================================
// Step 2 — Profile (was identity + location + presence).
// One step, three related fields: name + where + optional link.
// =============================================================================
function ProfileStep({
  form,
  patch,
  errors,
}: {
  form: FormState;
  patch: PatchFn;
  errors: ProfileErrors;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const [showAllGovernorates, setShowAllGovernorates] = useState(false);

  const isFreelance = form.companyType === ProducerCompanyTypes.FREELANCE;
  const nameLabel = isFreelance
    ? t('producerWizard.identity.freelanceName')
    : t('producerWizard.identity.companyName');
  const namePlaceholder = isFreelance
    ? t('producerWizard.identity.freelanceNamePlaceholder')
    : t('producerWizard.identity.companyNamePlaceholder');

  const visibleGovernorates = showAllGovernorates ? EgyptGovernorates : POPULAR_GOVERNORATES;
  const cities = form.governorate ? MajorCities[form.governorate] : [];

  return (
    <Stack gap={6}>
      <StepHeader
        title={t('producerWizard.profile.title')}
        subtitle={t('producerWizard.profile.subtitle')}
      />

      <Input
        label={nameLabel}
        placeholder={namePlaceholder}
        value={form.companyName}
        onChangeText={(v) => patch('companyName', v)}
        maxLength={120}
        autoCapitalize="words"
        error={errors.companyName}
      />

      <View style={{ gap: 6 }}>
        <Text variant="subhead" tone="secondary">
          {t('wizard.location.governorate')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {visibleGovernorates.map((g) => (
            <Chip
              key={g}
              label={governorateLabel(g, lang)}
              selected={form.governorate === g}
              onPress={() => {
                patch('governorate', g);
                patch('city', null);
              }}
            />
          ))}
          {!showAllGovernorates ? (
            <Chip
              label={t('wizard.identity.showAll')}
              selected={false}
              onPress={() => setShowAllGovernorates(true)}
            />
          ) : null}
        </View>
      </View>

      {form.governorate ? (
        <View style={{ gap: 6 }}>
          <Text variant="subhead" tone="secondary">
            {t('wizard.location.city')}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {cities.map((c) => (
              <Chip
                key={c}
                label={cityLabel(c, lang)}
                selected={form.city === c}
                onPress={() => patch('city', c)}
              />
            ))}
          </View>
        </View>
      ) : null}
      {errors.location ? (
        <Text variant="footnote" tone="danger" accessibilityLiveRegion="polite" style={{ marginTop: -space[4] }}>
          {errors.location}
        </Text>
      ) : null}

      <Input
        label={t('producerWizard.presence.website')}
        placeholder={t('producerWizard.presence.websitePlaceholder')}
        value={form.website}
        onChangeText={(v) => patch('website', v)}
        helper={t('producerWizard.presence.websiteHelper')}
        autoCapitalize="none"
        keyboardType="url"
        error={errors.website}
      />

      <PhoneField
        value={form.phone}
        onChange={(digits) => patch('phone', digits)}
        error={errors.phone}
      />
    </Stack>
  );
}

// =============================================================================
// Step 3 — Check & finish (A-15): the answers as an inset grouped list, label
// leading and value trailing. Each row reopens the step that owns it, with
// the values kept.
// =============================================================================
function ReviewStep({
  form,
  onEdit,
}: {
  form: FormState;
  onEdit: (step: Step) => void;
}) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const roleLabel = form.companyType
    ? t(`producerWizard.role.options.${form.companyType}.title`)
    : '—';
  const location =
    form.governorate === null ? '—' : locationLabel(form.city, form.governorate, lang);
  return (
    <Stack gap={6}>
      <StepHeader
        title={t('producerWizard.review.title')}
        subtitle={t('producerWizard.review.subtitle')}
      />
      <ListGroup>
        <ListRow kind="fact" title={t('producerWizard.review.role')} value={roleLabel} onPress={() => onEdit('role')} />
        <ListRow
          kind="fact"
          title={t('producerWizard.review.companyName')}
          value={form.companyName || '—'}
          onPress={() => onEdit('profile')}
        />
        <ListRow kind="fact" title={t('producerWizard.review.location')} value={location} onPress={() => onEdit('profile')} />
        <ListRow
          kind="fact"
          title={t('producerWizard.review.website')}
          value={form.website || '—'}
          onPress={() => onEdit('profile')}
        />
        <ListRow
          kind="fact"
          title={t('producerWizard.review.phone')}
          value={'\u2066' + (phoneInputToE164(form.phone) ?? '—') + '\u2069'}
          onPress={() => onEdit('profile')}
        />
      </ListGroup>
    </Stack>
  );
}
