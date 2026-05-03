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

import {
  Button,
  Chip,
  GlassBackdrop,
  Input,
  OptionRow,
  ProgressBar,
  Stack,
  Surface,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { createProducerProfile } from '@/src/lib/producer-client';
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

const STEPS = ['role', 'identity', 'location', 'presence', 'review'] as const;
type Step = (typeof STEPS)[number];

interface FormState {
  companyType: ProducerCompanyType | null;
  companyName: string;
  governorate: EgyptGovernorate | null;
  city: string | null;
  website: string;
}

const INITIAL_FORM: FormState = {
  companyType: null,
  companyName: '',
  governorate: null,
  city: null,
  website: '',
};

export default function ProducerOnboardingScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  const [stepIdx, setStepIdx] = useState(0);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [errors, setErrors] = useState<Partial<Record<Step, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const step: Step = STEPS[stepIdx];

  const patch = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (errors[step]) setErrors((e) => ({ ...e, [step]: undefined }));
  };

  const validateStep = (s: Step): string | null => {
    switch (s) {
      case 'role':
        if (!form.companyType) return t('producerWizard.errors.role');
        return null;
      case 'identity':
        if (form.companyName.trim().length < 2) return t('producerWizard.errors.companyName');
        return null;
      case 'location':
        if (!form.governorate || !form.city) return t('producerWizard.errors.location');
        return null;
      case 'presence':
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
      setErrors((e) => ({ ...e, [step]: err }));
      return;
    }
    if (stepIdx < STEPS.length - 1) setStepIdx(stepIdx + 1);
  };

  const goBack = () => {
    if (stepIdx === 0) router.back();
    else setStepIdx(stepIdx - 1);
  };

  const submit = async () => {
    if (submitting) return;
    setSubmitError(null);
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
      setSubmitError(t('producerWizard.errors.submit'));
      return;
    }
    setSubmitting(true);
    try {
      await createProducerProfile(parsed.data);
      markProfilePresent();
      router.replace('/(tabs)');
    } catch (err) {
      if (err instanceof ApiError) setSubmitError(err.message || t('producerWizard.errors.submit'));
      else setSubmitError(t('producerWizard.errors.submit'));
    } finally {
      setSubmitting(false);
    }
  };

  const isLast = step === 'review';

  return (
    <GlassBackdrop>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <View style={{ paddingHorizontal: space[5], paddingTop: space[3], gap: space[3] }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Pressable onPress={goBack} hitSlop={12}>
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
          {step === 'identity' ? <IdentityStep form={form} patch={patch} /> : null}
          {step === 'location' ? <LocationStep form={form} patch={patch} /> : null}
          {step === 'presence' ? <PresenceStep form={form} patch={patch} /> : null}
          {step === 'review' ? <ReviewStep form={form} /> : null}

          {errors[step] ? (
            <Text variant="caption" tone="danger" style={{ marginTop: space[4] }}>
              {errors[step]}
            </Text>
          ) : null}
          {submitError && isLast ? (
            <Text variant="caption" tone="danger" style={{ marginTop: space[4] }}>
              {submitError}
            </Text>
          ) : null}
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
    </GlassBackdrop>
  );
}

type PatchFn = <K extends keyof FormState>(key: K, value: FormState[K]) => void;

function StepHeader({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <Stack gap={2}>
      <Text variant="h1" tone="primary">
        {title}
      </Text>
      <Text variant="body" tone="secondary">
        {subtitle}
      </Text>
    </Stack>
  );
}

function RoleStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  return (
    <Stack gap={5}>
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

function IdentityStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  const isFreelance = form.companyType === ProducerCompanyTypes.FREELANCE;
  const label = isFreelance
    ? t('producerWizard.identity.freelanceName')
    : t('producerWizard.identity.companyName');
  const placeholder = isFreelance
    ? t('producerWizard.identity.freelanceNamePlaceholder')
    : t('producerWizard.identity.companyNamePlaceholder');
  return (
    <Stack gap={5}>
      <StepHeader
        title={t('producerWizard.identity.title')}
        subtitle={t('producerWizard.identity.subtitle')}
      />
      <Input
        label={label}
        placeholder={placeholder}
        value={form.companyName}
        onChangeText={(v) => patch('companyName', v)}
        maxLength={120}
        autoCapitalize="words"
      />
    </Stack>
  );
}

function LocationStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  const cities = form.governorate ? MajorCities[form.governorate] : [];
  return (
    <Stack gap={5}>
      <StepHeader
        title={t('producerWizard.location.title')}
        subtitle={t('producerWizard.location.subtitle')}
      />
      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
          {t('wizard.location.governorate')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {EgyptGovernorates.map((g) => (
            <Chip
              key={g}
              label={g}
              selected={form.governorate === g}
              onPress={() => {
                patch('governorate', g);
                patch('city', null);
              }}
            />
          ))}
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
                label={c}
                selected={form.city === c}
                onPress={() => patch('city', c)}
              />
            ))}
          </View>
        </View>
      ) : null}
    </Stack>
  );
}

function PresenceStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  return (
    <Stack gap={5}>
      <StepHeader
        title={t('producerWizard.presence.title')}
        subtitle={t('producerWizard.presence.subtitle')}
      />
      <Input
        label={t('producerWizard.presence.website')}
        placeholder={t('producerWizard.presence.websitePlaceholder')}
        value={form.website}
        onChangeText={(v) => patch('website', v)}
        helper={t('producerWizard.presence.websiteHelper')}
        autoCapitalize="none"
        keyboardType="url"
      />
    </Stack>
  );
}

function ReviewStep({ form }: { form: FormState }) {
  const { t } = useTranslation();
  const roleLabel = form.companyType
    ? t(`producerWizard.role.options.${form.companyType}.title`)
    : '—';
  const location = form.city && form.governorate ? `${form.city}, ${form.governorate}` : '—';
  return (
    <Stack gap={5}>
      <StepHeader
        title={t('producerWizard.review.title')}
        subtitle={t('producerWizard.review.subtitle')}
      />
      <Surface padding={5} radiusKey="lg">
        <Stack gap={3}>
          <Row label={t('producerWizard.review.role')} value={roleLabel} />
          <Row label={t('producerWizard.review.companyName')} value={form.companyName || '—'} />
          <Row label={t('producerWizard.review.location')} value={location} />
          <Row label={t('producerWizard.review.website')} value={form.website || '—'} />
        </Stack>
      </Surface>
    </Stack>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[3] }}>
      <Text variant="label" tone="secondary">
        {label}
      </Text>
      <Text variant="body" tone="primary" style={{ flex: 1, textAlign: 'right' }}>
        {value}
      </Text>
    </View>
  );
}
