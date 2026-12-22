import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type HostInstance, type ScrollViewInstance } from 'react-native';

import {
  BottomBar,
  Button,
  DateField,
  FieldError,
  FormMessage,
  Input,
  KeyboardScrollView,
  Segment,
  Stack,
  Text,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { PhoneField } from '@/src/components/PhoneField';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { setPhone } from '@/src/lib/auth-client';
import { phoneSaveErrorPlacement } from '@/src/lib/auth-error-codes';
import {
  issuesToFieldErrors,
  orphanMessage,
  serverErrorToFormErrors,
  type FieldErrorMap,
} from '@/src/lib/form-errors';
import { isEgyptGovernorate } from '@/src/lib/location-labels';
import { LOCATION_PICK_MODES } from '@/src/lib/location-search';
import { numericInput } from '@/src/lib/numeric-input';
import { EMPTY_BASICS_DRAFT } from '@/src/lib/onboarding-progress';
import { phoneInputToE164 } from '@/src/lib/phone-input';
import { skillPicksForSave } from '@/src/lib/skill-picks';
import { createTalentProfile } from '@/src/lib/talent-client';
import { valueLabelKey } from '@/src/lib/value-lists';
import { getTalentOnboarding, saveTalentOnboarding } from '@/src/store/onboarding';
import { getSkillTaxonomy } from '@/src/store/skill-taxonomy';
import { CreateTalentProfileInput } from '@/src/shared/dto/talent';
import type { Gender } from '@/src/shared/enums';
import { type EgyptGovernorate } from '@/src/shared/taxonomy/egypt';
import { LocationField } from '@/src/screens/location/LocationField';
import { ReferralCodeField } from '@/src/screens/auth/ReferralCodeField';
import { GUARDIAN_SETUP_ROUTE, TALENT_FUNNEL_ROUTES } from '@/src/lib/auth-routes';
import { isGuardianSetupRequired } from '@/src/lib/guardian-minors';
import { refreshPublicFeatures } from '@/src/store/public-features';
import { clearFunnel, getFunnel, type FunnelState } from '@/src/store/funnel';
import { markProfilePresent, useSession } from '@/src/store/session';

import { useProfileReferral } from './useProfileReferral';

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
//
// Referral safety net (referral contract §4): when the profile create asks
// for a referral code, the Referral code field appears at the end of the
// form and Continue redeems it before creating the profile again
// (useProfileReferral).
// =============================================================================

const MIN_ADULT_AGE = 18;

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

export function BasicsStep({ onDone }: BasicsStepProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  const toast = useToast();
  const session = useSession();
  const userId = session.status === 'signed-in' ? session.pair.user.id : null;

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
  const [typedName, setTypedName] = useState(saved.typedName);
  const [heightCm, setHeightCm] = useState(saved.heightCm);
  const [weightKg, setWeightKg] = useState(saved.weightKg);
  const [phone, setPhoneDigits] = useState(saved.phone);
  const [submitting, setSubmitting] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const referral = useProfileReferral(lang, scrollRef);

  // One write per committed change, not per keystroke — React batches the
  // render, and the draft is a handful of short strings.
  useEffect(() => {
    if (!userId) return;
    saveTalentOnboarding({
      userId,
      step: 0,
      basics: { dob, gender, governorate, typedName, heightCm, weightKg, phone },
    });
  }, [dob, gender, governorate, typedName, heightCm, weightKg, phone, userId]);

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

  // Q2.11 (T-03): validation used to be toast-only and one error at a time
  // — DOB, then gender, then governorate — with range messages ("Must be at
  // most 230") that never named the field they came from, and two stacked
  // toasts covering the Weight field and the Skip row. Errors belong under
  // the field that caused them, all at once, where the label says which
  // field it is. Round 4 (F): checked when a field is left, all on Continue.
  const errors = (() => {
    const next: FieldErrorMap<BasicsField> = {};
    if (needsTypedName && typedName.trim().length < 2) {
      next.displayName = t('wizard.errors.displayName');
    }
    if (!isValidDob(dob)) next.dob = t('wizard.errors.dob');
    else if (isUnderage(dob)) next.dob = t('wizard.errors.dobUnderage');
    if (!gender) next.gender = t('wizard.errors.gender');
    if (!governorate) next.governorate = t('wizard.errors.location');
    if (phoneInputToE164(phone) === null) next.phone = t('validation.phone.invalidFormat');
    return next;
  })();
  const formErrors = useFormErrors({
    order: BASICS_FIELDS,
    errors,
    values: { displayName: typedName, dob, gender, governorate, phone, heightCm, weightKg },
    scrollRef,
  });

  const submit = async () => {
    if (submitting || funnel === null) return;
    const fieldsOk = formErrors.validate();
    if (!referral.validate() || !fieldsOk) return;

    // Categories come from the pre-auth funnel; an empty set means the
    // funnel was skipped/cleared — send the user back to the picker
    // instead of submitting a payload the API will reject.
    if (funnel.categories.length === 0) {
      toast.showError(t('wizard.errors.categories'), { id: 'wizard-basics' });
      router.replace(TALENT_FUNNEL_ROUTES.Cats);
      return;
    }

    const heightParsed = heightCm.trim() ? Number.parseInt(heightCm, 10) : undefined;
    const weightParsed = weightKg.trim() ? Number.parseInt(weightKg, 10) : undefined;
    const displayName = (funnelStageName || funnelFullName || typedName).trim();

    const skillTaxonomy = getSkillTaxonomy();
    const parsed = CreateTalentProfileInput.safeParse({
      displayName,
      ...(funnelStageName ? { stageName: funnelStageName } : {}),
      dob: `${dob}T00:00:00.000Z`,
      gender,
      governorate,
      categories: funnel.categories,
      // Levels made valid for the taxonomy as it is now — the funnel's picks
      // may predate a scale change the background refresh brought in.
      ...(funnel.skills.length > 0
        ? { skillsDetailed: skillPicksForSave(funnel.skills, skillTaxonomy.index, skillTaxonomy.levels) }
        : {}),
      ...(heightParsed !== undefined ? { heightCm: heightParsed } : {}),
      ...(weightParsed !== undefined ? { weightKg: weightParsed } : {}),
      languages: ['Arabic'],
      dialects: ['EGYPTIAN'],
    });
    if (!parsed.success) {
      // The optional numeric fields are the ones that reach here — the
      // required four are caught above — so every issue has a field to sit
      // under. Anything unmapped is said once above Continue.
      const { fields, orphans } = issuesToFieldErrors(parsed.error.issues, t, {
        fields: BASICS_FIELDS,
      });
      formErrors.showServerErrors({ fields, message: orphanMessage(orphans) });
      return;
    }

    setSubmitting(true);
    try {
      try {
        await setPhone({ phone: phoneInputToE164(phone)! });
      } catch (err) {
        // A taken or refused number is the field's; a failed request is not
        // (it would block Continue until the number changed).
        const placed = phoneSaveErrorPlacement(err);
        if ('field' in placed) {
          formErrors.showServerErrors({ fields: { phone: t(placed.field) }, message: null });
        } else {
          toast.showError(t(placed.message), { id: 'wizard-basics' });
        }
        return;
      }
      const created = await referral.create(() => createTalentProfile(parsed.data));
      if (created.kind === 'stopped') {
        // The field says why; only a refusal about the account goes above Continue.
        formErrors.showServerErrors({ fields: {}, message: created.formKey ? t(created.formKey) : null });
        return;
      }
      // The profile now holds the funnel's categories, skills and names —
      // nothing reads the funnel after this point.
      await clearFunnel();
      markProfilePresent();
      onDone();
    } catch (err) {
      // B7: 409 GUARDIAN_SETUP_REQUIRED — a guardian account makes its
      // child's profile by guardian setup (the switch is on, whatever this
      // device last read). Read the switches and go there.
      if (isGuardianSetupRequired(err)) {
        void refreshPublicFeatures({ force: true });
        router.replace(GUARDIAN_SETUP_ROUTE as never);
        return;
      }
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
      // A refusal about the answers goes under them; a failure is a toast.
      const mapped =
        err instanceof ApiError ? serverErrorToFormErrors(err, t, { fields: BASICS_FIELDS }) : null;
      if (mapped) {
        formErrors.showServerErrors(mapped);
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
      <KeyboardScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: space[4],
          paddingTop: space[5],
          paddingBottom: space[6],
          gap: space[5],
        }}
      >
        <WithPageIllustration kind="comp-card">
          <Stack gap={1}>
            <Text variant="title1" accessibilityRole="header">
              {t('wizard.basics2.title')}
            </Text>
            <Text variant="callout" tone="secondary">
              {t('wizard.basics2.sub')}
            </Text>
          </Stack>
        </WithPageIllustration>

        {/* Required fields sit straight on the canvas — no "Required" card
            or dot: the optional ones below say ", optional" instead. */}
        {needsTypedName ? (
          <Input
            label={t('wizard.basics.displayName')}
            placeholder={t('wizard.basics.displayNamePlaceholder')}
            value={typedName}
            onChangeText={setTypedName}
            ref={formErrors.inputRef('displayName')}
            onBlur={() => formErrors.blur('displayName')}
            error={formErrors.errorFor('displayName')}
            maxLength={80}
            autoCapitalize="words"
          />
        ) : null}

        {/* DateField emits ISO datetime — sliced to YYYY-MM-DD to match the
            DOB helpers. maxDate = today minus 18y makes the underage check
            a UI invariant: no underage date is selectable. */}
        <View ref={formErrors.fieldRef('dob')} collapsable={false}>
          <DateField
            label={t('wizard.basics.dob')}
            placeholder={t('wizard.basics.dobPlaceholder')}
            value={dob ? `${dob}T00:00:00.000Z` : null}
            onChange={(iso) => setDob(iso.slice(0, 10))}
            helper={t('wizard.basics.dobHelper')}
            error={formErrors.errorFor('dob')}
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
        </View>

        {/* Gender is one exclusive choice: a segmented control (pilot A-09).
            Two options only; Non-binary and Prefer not to say are in Edit
            profile (UX phase B3a). Labels from the value lists. */}
        <FieldGroup
          label={t('wizard.basics.gender')}
          error={formErrors.errorFor('gender')}
          fieldRef={formErrors.fieldRef('gender')}
        >
          <Segment<Gender>
            value={gender}
            onChange={setGender}
            options={(['FEMALE', 'MALE'] as const).map((g) => ({
              value: g,
              label: t(valueLabelKey('gender', g)),
            }))}
          />
        </FieldGroup>

        {/* Round 2 (decision 5): one searchable sheet instead of the chip
            row; sign-up still asks for the governorate only. */}
        <View ref={formErrors.fieldRef('governorate')} collapsable={false}>
          <LocationField
            mode={LOCATION_PICK_MODES.GOVERNORATE}
            label={t('wizard.location.governorate')}
            value={governorate ? { governorate, city: null } : null}
            onChange={(picked) => setGovernorate(picked.governorate)}
            error={formErrors.errorFor('governorate')}
          />
        </View>

        <PhoneField
          ref={formErrors.inputRef('phone')}
          value={phone}
          onChange={setPhoneDigits}
          onBlur={() => formErrors.blur('phone')}
          error={formErrors.errorFor('phone')}
        />

        {/* Optional measurements: a footnote section header, then the
            fields. Continue below saves with or without them. */}
        <View style={{ gap: space[3], paddingTop: space[2] }}>
          <Text variant="footnote" tone="secondary" accessibilityRole="header">
            {t('wizard.basics2.later')}
          </Text>
          <View style={{ flexDirection: 'row', gap: space[3] }}>
            <View style={{ flex: 1 }}>
              <Input
                label={t('wizard.craft.height')}
                placeholder={t('wizard.craft.heightPlaceholder')}
                value={heightCm}
                onChangeText={(v) => setHeightCm(numericInput(v, 3))}
                ref={formErrors.inputRef('heightCm')}
                onBlur={() => formErrors.blur('heightCm')}
                error={formErrors.errorFor('heightCm')}
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Input
                label={t('wizard.basics2.weight', {
                  defaultValue: lang === 'ar' ? 'الوزن (كجم)' : 'Weight (kg)',
                })}
                value={weightKg}
                onChangeText={(v) => setWeightKg(numericInput(v, 3))}
                ref={formErrors.inputRef('weightKg')}
                onBlur={() => formErrors.blur('weightKg')}
                error={formErrors.errorFor('weightKg')}
                keyboardType="number-pad"
                maxLength={3}
              />
            </View>
          </View>
        </View>

        <ReferralCodeField field={referral.field} disabled={submitting} />
      </KeyboardScrollView>

      <BottomBar>
        <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
        <Button
          label={t('common.continue')}
          variant="primary"
          size="lg"
          fullWidth
          loading={submitting}
          onPress={() => void submit()}
        />
      </BottomBar>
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

/**
 * Label + control + inline error for the controls that are not an Input
 * (the gender segment) — same label style and error spot as Input.
 */
function FieldGroup({
  label,
  error,
  fieldRef,
  children,
}: {
  label: string;
  error?: string;
  fieldRef?: (node: HostInstance | null) => void;
  children: React.ReactNode;
}) {
  return (
    <View ref={fieldRef} collapsable={false} style={{ gap: 6 }}>
      <Text variant="subhead" tone="secondary">
        {label}
      </Text>
      {children}
      {error ? <FieldError message={error} /> : null}
    </View>
  );
}
