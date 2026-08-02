import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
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
  DateField,
  Input,
  OptionRow,
  ProgressBar,
  Segment,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { createTalentProfile } from '@/src/lib/talent-client';
import { formatZodIssues } from '@/src/lib/zod-i18n';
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
import { clearSession, markProfilePresent } from '@/src/store/session';

// Three slim, themed steps — was six dense ones. Bio + extra languages /
// dialects move to profile-edit so the wizard ships only the essentials.
const STEPS = ['identity', 'craft', 'review'] as const;
type Step = (typeof STEPS)[number];

const CATEGORIES_MAX = 4;
const SKILLS_MAX = 30;
const MIN_ADULT_AGE = 18;
const HEIGHT_MIN = 100;
const HEIGHT_MAX = 230;

// Most Egyptian users live in these four governorates. Show them first;
// "show all" reveals the long list. Cuts the above-fold chip count from
// 27 → 4 on the location step.
const POPULAR_GOVERNORATES: readonly EgyptGovernorate[] = [
  'Cairo',
  'Giza',
  'Alexandria',
  'Qalyubia',
];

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
}

// Sensible defaults for Egyptian users — power-users edit later in profile-edit.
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
  languages: ['Arabic'],
  dialects: ['EGYPTIAN'],
};

export default function TalentOnboardingScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const router = useRouter();

  const [stepIdx, setStepIdx] = useState(0);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();

  const step: Step = STEPS[stepIdx];
  const patch = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const validateStep = (s: Step): string | null => {
    switch (s) {
      case 'identity':
        if (form.displayName.trim().length < 2) return t('wizard.errors.displayName');
        if (!isValidDob(form.dob)) return t('wizard.errors.dob');
        if (isUnderage(form.dob)) return t('wizard.errors.dobUnderage');
        if (!form.gender) return t('wizard.errors.gender');
        if (!form.governorate || !form.city) return t('wizard.errors.location');
        return null;
      case 'craft':
        if (form.categories.length < 1) return t('wizard.errors.categories');
        if (form.heightCm.trim().length > 0) {
          const parsed = Number.parseInt(form.heightCm, 10);
          if (!Number.isFinite(parsed) || parsed < HEIGHT_MIN || parsed > HEIGHT_MAX) {
            return t('wizard.errors.height');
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
      toast.showError(err, { id: `wizard-step-${step}` });
      return;
    }
    if (stepIdx < STEPS.length - 1) setStepIdx(stepIdx + 1);
  };

  const goBack = async () => {
    if (stepIdx > 0) {
      setStepIdx(stepIdx - 1);
      return;
    }
    // Step 1: there's no in-wizard previous step. Naive `router.back()`
    // dumps the user on /auth/phone (login) which is wrong — they're
    // already authenticated. Match Hinge/Tinder/Backstage: from the very
    // first onboarding step the only "out" is to sign out + restart.
    // We clear the session and route to the pre-auth role splash so the
    // user can pick a different role or re-authenticate cleanly.
    await clearSession();
    router.replace('/role-splash');
  };

  const submit = async () => {
    if (submitting) return;
    const payload = buildPayload(form);
    const parsed = CreateTalentProfileInput.safeParse(payload);
    if (!parsed.success) {
      toast.showErrors(formatZodIssues(parsed.error.issues, t));
      return;
    }
    setSubmitting(true);
    try {
      await createTalentProfile(parsed.data);
      markProfilePresent();
      router.replace('/(tabs)');
    } catch (err) {
      // Returning user with existing profile lands here with a 409 — same
      // toast voice as any other server error.
      toast.showServerError(
        err instanceof ApiError ? err.message : t('wizard.errors.submit'),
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
              accessibilityLabel={
                stepIdx === 0 ? t('common.signOut') : t('common.back')
              }
            >
              <Text variant="label" tone="secondary">
                {stepIdx === 0 ? t('common.signOut') : t('common.back')}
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
          {step === 'identity' ? <IdentityStep form={form} patch={patch} /> : null}
          {step === 'craft' ? <CraftStep form={form} patch={patch} /> : null}
          {step === 'review' ? <ReviewStep form={form} /> : null}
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
      </SafeAreaView>
    </View>
  );
}

type PatchFn = <K extends keyof FormState>(key: K, value: FormState[K]) => void;

// =============================================================================
// Step 1 — Identity (basics + location merged)
// =============================================================================
function IdentityStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();
  const [showAllGovernorates, setShowAllGovernorates] = useState(false);

  const genderOptions = useMemo(
    () => GenderValues.map((g) => ({ value: g, label: t(`wizard.basics.genderOptions.${g}`) })),
    [t],
  );

  const visibleGovernorates = showAllGovernorates ? EgyptGovernorates : POPULAR_GOVERNORATES;
  const cities = form.governorate ? MajorCities[form.governorate] : [];

  return (
    <Stack gap={6}>
      <StepHeader title={t('wizard.identity.title')} subtitle={t('wizard.identity.subtitle')} />

      <Input
        label={t('wizard.basics.displayName')}
        placeholder={t('wizard.basics.displayNamePlaceholder')}
        value={form.displayName}
        onChangeText={(v) => patch('displayName', v)}
        maxLength={80}
        autoCapitalize="words"
      />

      {/* DateField emits ISO datetime — we slice to YYYY-MM-DD because the
          rest of the wizard's DOB pipeline (isValidDob, isUnderage,
          buildPayload) expects that shape. The picker caps at "today minus
          MIN_ADULT_AGE years" so the underage check effectively becomes a
          UI invariant — no underage date is selectable. */}
      <DateField
        label={t('wizard.basics.dob')}
        placeholder={t('wizard.basics.dobPlaceholder')}
        value={form.dob ? `${form.dob}T00:00:00.000Z` : null}
        onChange={(iso) => patch('dob', iso.slice(0, 10))}
        helper={t('wizard.basics.dobHelper')}
        maxDate={(() => {
          const d = new Date();
          d.setFullYear(d.getFullYear() - MIN_ADULT_AGE);
          return d;
        })()}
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

      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
          {t('wizard.location.governorate')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {visibleGovernorates.map((g) => (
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

// =============================================================================
// Step 2 — Craft (categories + skills + optional height)
// -----------------------------------------------------------------------------
// Languages and dialects are not asked here — they're defaulted to
// ['Arabic'] / ['EGYPTIAN'] in INITIAL_FORM and editable post-wizard.
// =============================================================================
function CraftStep({ form, patch }: { form: FormState; patch: PatchFn }) {
  const { t } = useTranslation();

  const toggleCategory = (c: TalentCategory) => {
    if (form.categories.includes(c)) {
      patch('categories', form.categories.filter((x) => x !== c));
    } else if (form.categories.length < CATEGORIES_MAX) {
      patch('categories', [...form.categories, c]);
    }
  };

  const toggleSkill = (skill: string) => {
    const next = form.skills.includes(skill)
      ? form.skills.filter((x) => x !== skill)
      : form.skills.length < SKILLS_MAX
        ? [...form.skills, skill]
        : form.skills;
    patch('skills', next);
  };

  return (
    <Stack gap={6}>
      <StepHeader title={t('wizard.craft.title')} subtitle={t('wizard.craft.subtitle')} />

      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
          {t('wizard.craft.categoriesLabel')}
        </Text>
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
                onPress={() => toggleCategory(c)}
              />
            );
          })}
        </View>
        {form.categories.length >= CATEGORIES_MAX ? (
          <Text variant="caption" tone="tertiary">
            {t('wizard.categories.limit', { max: CATEGORIES_MAX })}
          </Text>
        ) : null}
      </View>

      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
          {t('wizard.craft.skillsLabel')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {TalentSkillVocabulary.map((s) => (
            <Chip
              key={s}
              label={s.replace(/_/g, ' ')}
              selected={form.skills.includes(s)}
              disabled={!form.skills.includes(s) && form.skills.length >= SKILLS_MAX}
              onPress={() => toggleSkill(s)}
              size="sm"
            />
          ))}
        </View>
      </View>

      <View style={{ gap: space[2] }}>
        <Text variant="label" tone="secondary">
          {t('wizard.craft.dialectsLabel')}
        </Text>
        <Text variant="caption" tone="tertiary">
          {t('wizard.craft.dialectsHint')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {DialectValues.map((d) => {
            const selected = form.dialects.includes(d);
            return (
              <Chip
                key={d}
                label={t(`wizard.skills.dialects.${d}`)}
                selected={selected}
                onPress={() => {
                  const next = selected
                    ? form.dialects.filter((x) => x !== d)
                    : [...form.dialects, d];
                  patch('dialects', next);
                }}
                size="sm"
              />
            );
          })}
        </View>
      </View>

      <Input
        label={t('wizard.craft.height')}
        placeholder={t('wizard.craft.heightPlaceholder')}
        value={form.heightCm}
        onChangeText={(v) => patch('heightCm', v.replace(/\D/g, '').slice(0, 3))}
        keyboardType="number-pad"
        helper={t('common.optional')}
        maxLength={3}
      />
    </Stack>
  );
}

// =============================================================================
// Step 3 — Review
// =============================================================================
function ReviewStep({ form }: { form: FormState }) {
  const { t } = useTranslation();
  const age = ageInYears(form.dob);
  const rows: Array<{ label: string; value: string }> = [
    { label: t('wizard.review.displayName'), value: form.displayName },
    // The row is labelled "Age" — show the computed age in years, not the
    // raw YYYY-MM-DD string the user picked.
    { label: t('wizard.review.age'), value: age !== null ? String(age) : form.dob },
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
      value:
        form.skills.length === 0
          ? t('common.optional')
          : form.skills.slice(0, 6).map((s) => s.replace(/_/g, ' ')).join(' · '),
    },
  ];

  return (
    <Stack gap={5}>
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

// =============================================================================
// Step header — the screen-level hero. Uses display type for confident
// hierarchy; subtitle stays small so the title carries the moment.
// =============================================================================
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

function isValidDob(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return false;
  const iso = date.toISOString().slice(0, 10);
  return iso === value;
}

/** Whole years elapsed since a YYYY-MM-DD date of birth; null if invalid. */
function ageInYears(value: string): number | null {
  if (!isValidDob(value)) return null;
  const dob = new Date(`${value}T00:00:00.000Z`);
  const now = new Date();
  return (
    now.getUTCFullYear() -
    dob.getUTCFullYear() -
    (now.getUTCMonth() < dob.getUTCMonth() ||
    (now.getUTCMonth() === dob.getUTCMonth() && now.getUTCDate() < dob.getUTCDate())
      ? 1
      : 0)
  );
}

function isUnderage(value: string): boolean {
  const age = ageInYears(value);
  return age !== null && age < MIN_ADULT_AGE;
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
  };
}
