import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';

import {
  Button,
  Chip,
  GlassBackdrop,
  Input,
  OptionRow,
  ProgressBar,
  Segment,
  Stack,
  Text,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space, typography } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { createTalentProfile } from '@/src/lib/talent-client';
import { CreateTalentProfileInput } from '@/src/shared/dto/talent';
import {
  DialectValues,
  GenderValues,
  TalentCategoryValues,
  type Dialect,
  type Gender,
  type TalentCategory,
} from '@/src/shared/enums';
import {
  EgyptGovernorates,
  MajorCities,
  TalentSkillVocabulary,
  type EgyptGovernorate,
} from '@/src/shared/taxonomy/egypt';
import { markProfilePresent } from '@/src/store/session';

const STEPS = ['basics', 'location', 'categories', 'skills', 'bio', 'review'] as const;
type Step = (typeof STEPS)[number];

const CATEGORIES_MAX = 4;
const BIO_MAX = 500;
const SKILLS_MAX = 30;
const MIN_ADULT_AGE = 18;
const HEIGHT_MIN = 100;
const HEIGHT_MAX = 230;
const LANGUAGE_SUGGESTIONS = ['Arabic', 'English', 'French', 'German', 'Italian', 'Spanish'] as const;

interface FormState {
  displayName: string;
  dob: string;
  gender: Gender | null;
  governorate: EgyptGovernorate | null;
  city: string | null;
  openToTravel: boolean;
  categories: TalentCategory[];
  heightCm: string;
  skills: string[];
  languages: string[];
  dialects: Dialect[];
  bio: string;
}

const INITIAL_FORM: FormState = {
  displayName: '',
  dob: '',
  gender: null,
  governorate: null,
  city: null,
  openToTravel: false,
  categories: [],
  heightCm: '',
  skills: [],
  languages: [],
  dialects: [],
  bio: '',
};

export default function TalentOnboardingScreen() {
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
      case 'basics':
        if (form.displayName.trim().length < 2) return t('wizard.errors.displayName');
        if (!isValidDob(form.dob)) return t('wizard.errors.dob');
        if (isUnderage(form.dob)) return t('wizard.errors.dobUnderage');
        if (!form.gender) return t('wizard.errors.gender');
        return null;
      case 'location':
        if (!form.governorate || !form.city) return t('wizard.errors.location');
        return null;
      case 'categories':
        if (form.categories.length < 1) return t('wizard.errors.categories');
        return null;
      case 'skills': {
        if (form.heightCm.trim().length === 0) return null;
        const parsed = Number.parseInt(form.heightCm, 10);
        if (!Number.isFinite(parsed) || parsed < HEIGHT_MIN || parsed > HEIGHT_MAX) {
          return t('wizard.errors.height');
        }
        return null;
      }
      case 'bio':
        if (form.bio.length > BIO_MAX) return t('wizard.errors.bio');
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
    const payload = buildPayload(form);
    const parsed = CreateTalentProfileInput.safeParse(payload);
    if (!parsed.success) {
      setSubmitError(t('wizard.errors.submit'));
      return;
    }
    setSubmitting(true);
    try {
      await createTalentProfile(parsed.data);
      markProfilePresent();
      router.replace('/(tabs)');
    } catch (err) {
      if (err instanceof ApiError) setSubmitError(err.message || t('wizard.errors.submit'));
      else setSubmitError(t('wizard.errors.submit'));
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
          {step === 'basics' ? <BasicsStep form={form} patch={patch} /> : null}
          {step === 'location' ? <LocationStep form={form} patch={patch} /> : null}
          {step === 'categories' ? <CategoriesStep form={form} patch={patch} /> : null}
          {step === 'skills' ? <SkillsStep form={form} patch={patch} /> : null}
          {step === 'bio' ? <BioStep form={form} patch={patch} /> : null}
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
            label={isLast ? t('wizard.review.submit') : t('common.continue')}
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

function BasicsStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  const genderOptions = useMemo(
    () => GenderValues.map((g) => ({ value: g, label: t(`wizard.basics.genderOptions.${g}`) })),
    [t],
  );
  return (
    <Stack gap={5}>
      <StepHeader title={t('wizard.basics.title')} subtitle={t('wizard.basics.subtitle')} />
      <Input
        label={t('wizard.basics.displayName')}
        placeholder={t('wizard.basics.displayNamePlaceholder')}
        value={form.displayName}
        onChangeText={(v) => patch('displayName', v)}
        maxLength={80}
        autoCapitalize="words"
      />
      <Input
        label={t('wizard.basics.dob')}
        placeholder={t('wizard.basics.dobPlaceholder')}
        value={form.dob}
        onChangeText={(v) => patch('dob', v)}
        maxLength={10}
        keyboardType="numbers-and-punctuation"
        helper={t('wizard.basics.dobHelper')}
      />
      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
          {t('wizard.basics.gender')}
        </Text>
        <Segment<Gender>
          value={form.gender}
          onChange={(g) => patch('gender', g)}
          options={genderOptions}
        />
      </View>
    </Stack>
  );
}

function LocationStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  const cities = form.governorate ? MajorCities[form.governorate] : [];
  return (
    <Stack gap={5}>
      <StepHeader title={t('wizard.location.title')} subtitle={t('wizard.location.subtitle')} />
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
      <OptionRow
        title={t('wizard.location.travel')}
        selected={form.openToTravel}
        onPress={() => patch('openToTravel', !form.openToTravel)}
      />
    </Stack>
  );
}

function CategoriesStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  const toggle = (c: TalentCategory) => {
    if (form.categories.includes(c)) {
      patch(
        'categories',
        form.categories.filter((x) => x !== c),
      );
    } else if (form.categories.length < CATEGORIES_MAX) {
      patch('categories', [...form.categories, c]);
    }
  };
  return (
    <Stack gap={5}>
      <StepHeader
        title={t('wizard.categories.title')}
        subtitle={t('wizard.categories.subtitle')}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {TalentCategoryValues.map((c) => {
          const selected = form.categories.includes(c);
          const full = form.categories.length >= CATEGORIES_MAX && !selected;
          return (
            <Chip
              key={c}
              label={t(`wizard.categories.options.${c}`)}
              selected={selected}
              disabled={full}
              onPress={() => toggle(c)}
            />
          );
        })}
      </View>
      {form.categories.length >= CATEGORIES_MAX ? (
        <Text variant="caption" tone="tertiary">
          {t('wizard.categories.limit', { max: CATEGORIES_MAX })}
        </Text>
      ) : null}
    </Stack>
  );
}

function SkillsStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  const toggleList = <T extends string>(key: keyof FormState, list: T[], value: T) => {
    const next = list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
    patch(key, next as never);
  };
  return (
    <Stack gap={5}>
      <StepHeader title={t('wizard.skills.title')} subtitle={t('wizard.skills.subtitle')} />
      <Input
        label={t('wizard.skills.height')}
        placeholder={t('wizard.skills.heightPlaceholder')}
        value={form.heightCm}
        onChangeText={(v) => patch('heightCm', v.replace(/\D/g, '').slice(0, 3))}
        keyboardType="number-pad"
        helper={t('common.optional')}
        maxLength={3}
      />
      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
          {t('wizard.skills.skillsLabel')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {TalentSkillVocabulary.map((s) => (
            <Chip
              key={s}
              label={s.replace(/_/g, ' ')}
              selected={form.skills.includes(s)}
              disabled={!form.skills.includes(s) && form.skills.length >= SKILLS_MAX}
              onPress={() => toggleList('skills', form.skills, s)}
              size="sm"
            />
          ))}
        </View>
      </View>
      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
          {t('wizard.skills.languagesLabel')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {LANGUAGE_SUGGESTIONS.map((lang) => (
            <Chip
              key={lang}
              label={t(`wizard.skills.languagesList.${lang}`, { defaultValue: lang })}
              selected={form.languages.includes(lang)}
              onPress={() => toggleList('languages', form.languages, lang)}
              size="sm"
            />
          ))}
        </View>
      </View>
      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
          {t('wizard.skills.dialectsLabel')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {DialectValues.map((d) => (
            <Chip
              key={d}
              label={t(`wizard.skills.dialects.${d}`)}
              selected={form.dialects.includes(d)}
              onPress={() => toggleList('dialects', form.dialects, d)}
              size="sm"
            />
          ))}
        </View>
      </View>
    </Stack>
  );
}

function BioStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  return (
    <Stack gap={5}>
      <StepHeader title={t('wizard.bio.title')} subtitle={t('wizard.bio.subtitle')} />
      <View
        style={{
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: theme.border,
          backgroundColor: theme.surface,
          padding: space[4],
        }}
      >
        <TextInput
          multiline
          value={form.bio}
          onChangeText={(v) => patch('bio', v.slice(0, BIO_MAX))}
          placeholder={t('wizard.bio.placeholder')}
          placeholderTextColor={theme.text.tertiary}
          style={{
            minHeight: 140,
            textAlignVertical: 'top',
            fontSize: typography.scale.body.size,
            lineHeight: typography.scale.body.lineHeight,
            color: theme.text.primary,
          }}
        />
      </View>
      <Text variant="caption" tone="tertiary" align="right">
        {t('wizard.bio.counter', { current: form.bio.length, max: BIO_MAX })}
      </Text>
    </Stack>
  );
}

function ReviewStep({ form }: { form: FormState }) {
  const { t } = useTranslation();
  const rows: Array<{ label: string; value: string }> = [
    { label: t('wizard.review.displayName'), value: form.displayName },
    { label: t('wizard.review.age'), value: form.dob },
    {
      label: t('wizard.review.gender'),
      value: form.gender ? t(`wizard.basics.genderOptions.${form.gender}`) : '—',
    },
    {
      label: t('wizard.review.location'),
      value: [form.city, form.governorate].filter(Boolean).join(', ') || '—',
    },
    {
      label: t('wizard.review.categories'),
      value: form.categories.map((c) => t(`wizard.categories.options.${c}`)).join(' · ') || '—',
    },
    {
      label: t('wizard.review.skills'),
      value: form.skills.slice(0, 6).map((s) => s.replace(/_/g, ' ')).join(' · ') || '—',
    },
    {
      label: t('wizard.review.languages'),
      value: form.languages.join(' · ') || '—',
    },
    { label: t('wizard.review.bio'), value: form.bio || '—' },
  ];
  return (
    <Stack gap={4}>
      <StepHeader title={t('wizard.review.title')} subtitle={t('wizard.review.subtitle')} />
      <Stack gap={3}>
        {rows.map((r) => (
          <ReviewRow key={r.label} label={r.label} value={r.value} />
        ))}
      </Stack>
    </Stack>
  );
}

function ReviewRow({ label, value }: { label: string; value: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        paddingVertical: space[3],
        paddingHorizontal: space[4],
        borderRadius: radius.md,
        borderWidth: 1,
        borderColor: theme.border,
        backgroundColor: theme.surface,
      }}
    >
      <Text variant="caption" tone="tertiary" weight="500">
        {label}
      </Text>
      <Text variant="body" tone="primary" style={{ marginTop: 2 }}>
        {value}
      </Text>
    </View>
  );
}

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

function isValidDob(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return false;
  const iso = date.toISOString().slice(0, 10);
  return iso === value;
}

function isUnderage(value: string): boolean {
  if (!isValidDob(value)) return false;
  const dob = new Date(`${value}T00:00:00.000Z`);
  const now = new Date();
  const age =
    now.getUTCFullYear() -
    dob.getUTCFullYear() -
    (now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate())
      ? 1
      : 0);
  return age < MIN_ADULT_AGE;
}

function buildPayload(form: FormState) {
  const heightParsed = form.heightCm.trim() ? Number.parseInt(form.heightCm, 10) : undefined;
  return {
    displayName: form.displayName.trim(),
    dob: `${form.dob}T00:00:00.000Z`,
    gender: form.gender ?? undefined,
    city: form.city ?? '',
    governorate: form.governorate ?? '',
    categories: form.categories,
    heightCm: heightParsed,
    languages: form.languages,
    dialects: form.dialects,
    skills: form.skills,
    openToTravel: form.openToTravel,
    bio: form.bio.trim() || undefined,
  };
}
