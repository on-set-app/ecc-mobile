import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Button,
  Chip,
  Input,
  OptionRow,
  ProgressBar,
  Stack,
  Surface,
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
  const [phoneError, setPhoneError] = useState<string | undefined>(undefined);
  const toast = useToast();

  const step: Step = STEPS[stepIdx];

  const patch = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (key === 'phone') setPhoneError(undefined);
  };

  const validateStep = (s: Step): string | null => {
    switch (s) {
      case 'role':
        if (!form.companyType) return t('producerWizard.errors.role');
        return null;
      case 'profile':
        if (form.companyName.trim().length < 2) return t('producerWizard.errors.companyName');
        if (!form.governorate || !form.city) return t('producerWizard.errors.location');
        if (phoneInputToE164(form.phone) === null) return t('validation.phone.invalidFormat');
        if (form.website.trim().length > 0) {
          try {
            new URL(form.website.trim());
          } catch {
            return t('producerWizard.errors.website');
          }
        }
        return null;
      case 'review':
        return null;
    }
  };

  const goNext = () => {
    const err = validateStep(step);
    if (err) {
      toast.showError(err, { id: `producer-step-${step}` });
      return;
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
        setPhoneError(message);
        toast.showError(message, { id: 'producer-phone' });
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
        <View style={{ paddingHorizontal: space[5], paddingTop: space[3], gap: space[3] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Pressable
              onPress={goBack}
              hitSlop={12}
              accessibilityRole="button"
              // QA 2026-11-02: step 0 was labelled "Sign out" but (on purpose)
              // keeps the session and returns to the account-type chooser.
              // Say what it does.
              accessibilityLabel={t('common.back')}
            >
              <Text variant="label" tone="secondary">
                {t('common.back')}
              </Text>
            </Pressable>
            <Text variant="caption" tone="tertiary">
              {t('wizard.step', { current: stepIdx + 1, total: STEPS.length })}
            </Text>
          </View>
          <ProgressBar value={stepIdx + 1} max={STEPS.length} />
        </View>

        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            paddingHorizontal: space[5],
            paddingTop: space[6],
            paddingBottom: space[8],
          }}
        >
          {step === 'role' ? <RoleStep form={form} patch={patch} /> : null}
          {step === 'profile' ? (
            <ProfileStep form={form} patch={patch} phoneError={phoneError} />
          ) : null}
          {step === 'review' ? <ReviewStep form={form} /> : null}
        </ScrollView>

        <View style={{ paddingHorizontal: space[5], paddingBottom: space[6], paddingTop: space[3] }}>
          <Button
            label={isLast ? t('producerWizard.review.submit') : t('common.continue')}
            variant="primary"
            size="lg"
            fullWidth
            loading={submitting}
            onPress={isLast ? submit : goNext}
          />
        </View>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

type PatchFn = <K extends keyof FormState>(key: K, value: FormState[K]) => void;

// Display-typography step header — same hero hierarchy as the talent wizard.
function StepHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <Stack gap={2}>
      <Text variant="display" tone="primary">
        {title}
      </Text>
      <Text variant="body" tone="secondary">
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
  phoneError,
}: {
  form: FormState;
  patch: PatchFn;
  phoneError?: string;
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
      />

      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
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
        <View style={{ gap: space[2] }}>
          <Text variant="label" tone="secondary">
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

      <Input
        label={t('producerWizard.presence.website')}
        placeholder={t('producerWizard.presence.websitePlaceholder')}
        value={form.website}
        onChangeText={(v) => patch('website', v)}
        helper={t('producerWizard.presence.websiteHelper')}
        autoCapitalize="none"
        keyboardType="url"
      />

      <PhoneField
        value={form.phone}
        onChange={(digits) => patch('phone', digits)}
        error={phoneError}
      />
    </Stack>
  );
}

// =============================================================================
// Step 3 — Review.
// =============================================================================
function ReviewStep({ form }: { form: FormState }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const roleLabel = form.companyType
    ? t(`producerWizard.role.options.${form.companyType}.title`)
    : '—';
  const location =
    form.governorate === null ? '—' : locationLabel(form.city, form.governorate, lang);
  return (
    <Stack gap={5}>
      <StepHeader
        title={t('producerWizard.review.title')}
        subtitle={t('producerWizard.review.subtitle')}
      />
      <Surface padding={5} radiusKey="lg" variant="outlined">
        <Stack gap={3}>
          <Row label={t('producerWizard.review.role')} value={roleLabel} />
          <Row label={t('producerWizard.review.companyName')} value={form.companyName || '—'} />
          <Row label={t('producerWizard.review.location')} value={location} />
          <Row label={t('producerWizard.review.website')} value={form.website || '—'} />
          <Row
            label={t('producerWizard.review.phone')}
            value={'\u2066' + (phoneInputToE164(form.phone) ?? '—') + '\u2069'}
          />
        </Stack>
      </Surface>
    </Stack>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  const { i18n } = useTranslation();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[3] }}>
      <Text variant="label" tone="secondary">
        {label}
      </Text>
      {/* Logical end alignment — RN textAlign is physical, so flip per
          language (same pattern as threads/[id]). */}
      <Text
        variant="body"
        tone="primary"
        style={{ flex: 1, textAlign: i18n.language === 'ar' ? 'left' : 'right' }}
      >
        {value}
      </Text>
    </View>
  );
}
