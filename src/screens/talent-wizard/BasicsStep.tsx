import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';

import { Button, Chip, DateField, Input, Stack, Text, useToast } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space } from '@/src/design/tokens';
import { PhoneField } from '@/src/components/PhoneField';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { setPhone } from '@/src/lib/auth-client';
import { AUTH_ERROR_CODES, isAuthError } from '@/src/lib/auth-error-codes';
import { governorateLabel, isEgyptGovernorate } from '@/src/lib/location-labels';
import { EMPTY_BASICS_DRAFT } from '@/src/lib/onboarding-progress';
import { phoneInputToE164 } from '@/src/lib/phone-input';
import { createTalentProfile } from '@/src/lib/talent-client';
import { formatZodIssue } from '@/src/lib/zod-i18n';
import { getTalentOnboarding, saveTalentOnboarding } from '@/src/store/onboarding';
import { CreateTalentProfileInput } from '@/src/shared/dto/talent';
import type { Gender } from '@/src/shared/enums';
import { EgyptGovernorates, type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import { clearFunnel, getFunnel, type FunnelState } from '@/src/store/funnel';
import { markProfilePresent } from '@/src/store/session';

// =============================================================================
// Wizard step 1 — "Your basics".
// -----------------------------------------------------------------------------
// CRITICAL SEQUENCING: the talent profile is CREATED when this step's
// Continue is pressed — NOT at wizard end — because media register resolves
// talentId from the authed user and 404s without an existing profile. The
// photo + verify steps run post-create and are individually skippable.
//
// displayName precedence: funnel.stageName || funnel.fullName || typed
// fallback. The fallback Input only renders when BOTH funnel names are
// empty (existing user relogging after the funnel store was cleared).
// On 409 (profile already exists) we treat create as success and advance.
//
// Phone (2026-11-02): login moved to email, so the contact number is asked
// here. It is saved through PUT /me/phone BEFORE the profile is created — a
// taken number must be fixable on this screen, not after a profile exists —
// and it is never marked verified.
// =============================================================================

const MIN_ADULT_AGE = 18;

// Most Egyptian users live in these four governorates — show them first,
// "show all" reveals the rest (same pattern as the old IdentityStep).
const POPULAR_GOVERNORATES: readonly EgyptGovernorate[] = [
  'Cairo',
  'Giza',
  'Alexandria',
  'Qalyubia',
];

const REQUIRED_DOT_SIZE = 8;

export interface BasicsStepProps {
  onDone: () => void;
}

const BASICS_FIELDS = [
  'displayName',
  'dob',
  'gender',
  'governorate',
  'phone',
  'heightCm',
  'weightKg',
] as const;

type BasicsField = (typeof BASICS_FIELDS)[number];

function isBasicsField(value: string): value is BasicsField {
  return (BASICS_FIELDS as readonly string[]).includes(value);
}

export function BasicsStep({ onDone }: BasicsStepProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();

  const [funnel, setFunnel] = useState<FunnelState | null>(null);
  // Q2.11 (T-05): seeded from the saved draft, so a refresh (or the OS
  // reclaiming the app) no longer wipes a date of birth the user had to
  // scroll two decades to find.
  const saved = getTalentOnboarding()?.basics ?? EMPTY_BASICS_DRAFT;
  const [dob, setDob] = useState(saved.dob);
  const [gender, setGender] = useState<Gender | null>(saved.gender as Gender | null);
  const [governorate, setGovernorate] = useState<EgyptGovernorate | null>(
    isEgyptGovernorate(saved.governorate) ? saved.governorate : null,
  );
  const [showAllGovernorates, setShowAllGovernorates] = useState(
    // A saved governorate outside the popular four would otherwise be
    // invisible under a collapsed chip row.
    isEgyptGovernorate(saved.governorate) &&
      !POPULAR_GOVERNORATES.includes(saved.governorate),
  );
  const [typedName, setTypedName] = useState(saved.typedName);
  const [heightCm, setHeightCm] = useState(saved.heightCm);
  const [weightKg, setWeightKg] = useState(saved.weightKg);
  const [phone, setPhoneDigits] = useState(saved.phone);
  const [submitting, setSubmitting] = useState(false);
  // Q2.11 (T-03): validation used to be toast-only and one error at a time
  // — DOB, then gender, then governorate — with range messages ("Must be at
  // most 230") that never named the field they came from, and two stacked
  // toasts covering the Weight field and the Skip row. Errors belong under
  // the field that caused them, all at once, where the label says which
  // field it is.
  const [errors, setErrors] = useState<Partial<Record<BasicsField, string>>>({});

  const clearError = (field: BasicsField) =>
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));

  // One write per committed change, not per keystroke — React batches the
  // render, and the draft is a handful of short strings.
  useEffect(() => {
    saveTalentOnboarding({
      step: 0,
      basics: { dob, gender, governorate, typedName, heightCm, weightKg, phone },
    });
  }, [dob, gender, governorate, typedName, heightCm, weightKg, phone]);

  useEffect(() => {
    let cancelled = false;
    void getFunnel().then((state) => {
      if (!cancelled) setFunnel(state);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // A stage name shorter than the shared contract's min(2) — possible when
  // signup let a single character through — is treated as absent rather
  // than dead-ending the submit on a field this screen cannot edit.
  const rawStageName = funnel?.stageName?.trim() ?? '';
  const funnelStageName = rawStageName.length >= 2 ? rawStageName : '';
  const funnelFullName = funnel?.fullName.trim() ?? '';
  const needsTypedName = funnel !== null && funnelStageName === '' && funnelFullName === '';

  const visibleGovernorates = showAllGovernorates ? EgyptGovernorates : POPULAR_GOVERNORATES;

  /** Every required field that is missing or wrong — not just the first. */
  const validate = (): Partial<Record<BasicsField, string>> => {
    const next: Partial<Record<BasicsField, string>> = {};
    if (needsTypedName && typedName.trim().length < 2) {
      next.displayName = t('wizard.errors.displayName');
    }
    if (!isValidDob(dob)) next.dob = t('wizard.errors.dob');
    else if (isUnderage(dob)) next.dob = t('wizard.errors.dobUnderage');
    if (!gender) next.gender = t('wizard.errors.gender');
    if (!governorate) next.governorate = t('wizard.errors.location');
    if (phoneInputToE164(phone) === null) next.phone = t('validation.phone.invalidFormat');
    return next;
  };

  const submit = async () => {
    if (submitting || funnel === null) return;

    const found = validate();
    if (Object.keys(found).length > 0) {
      setErrors(found);
      return;
    }
    setErrors({});

    // Categories come from the pre-auth funnel; an empty set means the
    // funnel was skipped/cleared — send the user back to the picker
    // instead of submitting a payload the API will reject.
    if (funnel.categories.length === 0) {
      toast.showError(t('wizard.errors.categories'), { id: 'wizard-basics' });
      router.replace('/funnel/cats');
      return;
    }

    const heightParsed = heightCm.trim() ? Number.parseInt(heightCm, 10) : undefined;
    const weightParsed = weightKg.trim() ? Number.parseInt(weightKg, 10) : undefined;
    const displayName = (funnelStageName || funnelFullName || typedName).trim();

    const parsed = CreateTalentProfileInput.safeParse({
      displayName,
      ...(funnelStageName ? { stageName: funnelStageName } : {}),
      dob: `${dob}T00:00:00.000Z`,
      gender,
      governorate,
      categories: funnel.categories,
      ...(funnel.skills.length > 0 ? { skillsDetailed: funnel.skills } : {}),
      ...(heightParsed !== undefined ? { heightCm: heightParsed } : {}),
      ...(weightParsed !== undefined ? { weightKg: weightParsed } : {}),
      languages: ['Arabic'],
      dialects: ['EGYPTIAN'],
    });
    if (!parsed.success) {
      // The optional numeric fields are the ones that reach here — the
      // required four are caught above — so every issue has a field to sit
      // under. Anything unmapped still gets a toast rather than vanishing.
      const next: Partial<Record<BasicsField, string>> = {};
      const orphans: string[] = [];
      for (const issue of parsed.error.issues) {
        const field = String(issue.path[0] ?? '');
        if (isBasicsField(field)) {
          if (!next[field]) next[field] = formatZodIssue(issue, t);
        } else {
          orphans.push(formatZodIssue(issue, t));
        }
      }
      setErrors(next);
      if (orphans.length > 0) toast.showErrors(orphans);
      return;
    }

    setSubmitting(true);
    try {
      try {
        await setPhone({ phone: phoneInputToE164(phone)! });
      } catch (err) {
        setErrors({
          phone: isAuthError(err, AUTH_ERROR_CODES.PhoneInUse)
            ? t('auth.phoneInUse')
            : t('auth.phoneSaveFailed'),
        });
        return;
      }
      await createTalentProfile(parsed.data);
      // The profile now holds the funnel's categories, skills and names —
      // nothing reads the funnel after this point.
      await clearFunnel();
      markProfilePresent();
      onDone();
    } catch (err) {
      // 409 — profile already exists (returning user): navigationally a
      // success, the remaining steps only add media on top of it. Tell the
      // user their edits on THIS screen were not applied (review finding:
      // silently discarding corrections reads as saved).
      if (err instanceof ApiError && err.status === 409) {
        toast.showInfo(t('wizard.basics2.alreadySaved'), { id: 'wizard-basics' });
        markProfilePresent();
        onDone();
        return;
      }
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'wizard.errors.submit' }),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: space[5],
          paddingTop: space[5],
          paddingBottom: space[6],
          gap: space[5],
        }}
      >
        <Stack gap={2}>
          <Text variant="display" tone="primary">
            {t('wizard.basics2.title')}
          </Text>
          <Text variant="body" tone="secondary">
            {t('wizard.basics2.sub')}
          </Text>
        </Stack>

        {/* Required card — violet dot marks the must-fill block. */}
        <View
          style={{
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: theme.border,
            backgroundColor: theme.surface,
            padding: space[4],
            gap: space[5],
          }}
        >
          <Stack direction="row" gap={2} align="center">
            <View
              style={{
                width: REQUIRED_DOT_SIZE,
                height: REQUIRED_DOT_SIZE,
                borderRadius: REQUIRED_DOT_SIZE / 2,
                backgroundColor: theme.accent,
              }}
            />
            <Text variant="label" tone="secondary" weight="600">
              {t('wizard.basics2.required')}
            </Text>
          </Stack>

          {needsTypedName ? (
            <Input
              label={t('wizard.basics.displayName')}
              placeholder={t('wizard.basics.displayNamePlaceholder')}
              value={typedName}
              onChangeText={(v) => {
                setTypedName(v);
                clearError('displayName');
              }}
              error={errors.displayName}
              maxLength={80}
              autoCapitalize="words"
            />
          ) : null}

          {/* DateField emits ISO datetime — sliced to YYYY-MM-DD to match the
              DOB helpers. maxDate = today minus 18y makes the underage check
              a UI invariant: no underage date is selectable. */}
          <DateField
            label={t('wizard.basics.dob')}
            placeholder={t('wizard.basics.dobPlaceholder')}
            value={dob ? `${dob}T00:00:00.000Z` : null}
            onChange={(iso) => {
              setDob(iso.slice(0, 10));
              clearError('dob');
            }}
            helper={t('wizard.basics.dobHelper')}
            error={errors.dob}
            maxDate={(() => {
              // Derived from the same UTC calendar ageInYears() checks, so
              // the picker cap and the validator agree on 18th birthdays
              // across timezones (review finding).
              const now = new Date();
              return new Date(
                now.getUTCFullYear() - MIN_ADULT_AGE,
                now.getUTCMonth(),
                now.getUTCDate(),
              );
            })()}
          />

          <View style={{ gap: space[2] }}>
            <Text variant="label" tone="secondary">
              {t('wizard.basics.gender')}
            </Text>
            {/* Two chips only — the Gender enum keeps OTHER server-side, the
                ON-SET wizard deliberately doesn't render it. */}
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              {(['MALE', 'FEMALE'] as const).map((g) => (
                <Chip
                  key={g}
                  label={t(`wizard.basics.genderOptions.${g}`)}
                  selected={gender === g}
                  onPress={() => {
                    setGender(g);
                    clearError('gender');
                  }}
                />
              ))}
            </View>
            <FieldError message={errors.gender} />
          </View>

          <View style={{ gap: space[2] }}>
            <Text variant="label" tone="secondary">
              {t('wizard.location.governorate')}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {visibleGovernorates.map((g) => (
                <Chip
                  key={g}
                  label={governorateLabel(g, lang)}
                  selected={governorate === g}
                  onPress={() => {
                    setGovernorate(g);
                    clearError('governorate');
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
            <FieldError message={errors.governorate} />
          </View>

          <PhoneField
            value={phone}
            onChange={(digits) => {
              setPhoneDigits(digits);
              clearError('phone');
            }}
            error={errors.phone}
          />
        </View>

        {/* "Add later" card — outlined, all optional. */}
        <View
          style={{
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: theme.border,
            padding: space[4],
            gap: space[4],
          }}
        >
          <Text variant="label" tone="tertiary" weight="600">
            {t('wizard.basics2.later')}
          </Text>
          <Input
            label={t('wizard.craft.height')}
            placeholder={t('wizard.craft.heightPlaceholder')}
            value={heightCm}
            onChangeText={(v) => {
              setHeightCm(v.replace(/\D/g, '').slice(0, 3));
              clearError('heightCm');
            }}
            error={errors.heightCm}
            keyboardType="number-pad"
            maxLength={3}
          />
          <Input
            label={t('wizard.basics2.weight', {
              defaultValue: lang === 'ar' ? 'الوزن (كجم)' : 'Weight (kg)',
            })}
            value={weightKg}
            onChangeText={(v) => {
              setWeightKg(v.replace(/\D/g, '').slice(0, 3));
              clearError('weightKg');
            }}
            error={errors.weightKg}
            keyboardType="number-pad"
            maxLength={3}
          />
          <Pressable
            onPress={() => void submit()}
            disabled={submitting}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('wizard.basics2.skip')}
            style={{ alignSelf: 'flex-start' }}
          >
            <Text variant="label" tone="accent" weight="600">
              {t('wizard.basics2.skip')}
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <View style={{ paddingHorizontal: space[5], paddingBottom: space[6], paddingTop: space[3] }}>
        <Button
          label={t('common.continue')}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={() => void submit()}
        />
      </View>
    </View>
  );
}

// =============================================================================
// DOB helpers — copied from the pre-rebuild wizard so the cap/underage
// semantics stay byte-identical.
// =============================================================================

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
  const dobDate = new Date(`${value}T00:00:00.000Z`);
  const now = new Date();
  return (
    now.getUTCFullYear() -
    dobDate.getUTCFullYear() -
    (now.getUTCMonth() < dobDate.getUTCMonth() ||
    (now.getUTCMonth() === dobDate.getUTCMonth() && now.getUTCDate() < dobDate.getUTCDate())
      ? 1
      : 0)
  );
}

function isUnderage(value: string): boolean {
  const age = ageInYears(value);
  return age !== null && age < MIN_ADULT_AGE;
}

/** Inline error under a chip group — Input and DateField render their own. */
function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <Text variant="caption" tone="danger">
      {message}
    </Text>
  );
}
