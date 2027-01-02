import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, type ScrollViewInstance } from 'react-native';

import { PhoneField } from '@/src/components/PhoneField';
import {
  Button,
  DateField,
  FieldError,
  FormMessage,
  Input,
  Segment,
  Text,
  useToast,
} from '@/src/design/components';
import { space } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { setPhone } from '@/src/lib/auth-client';
import { phoneSaveErrorPlacement } from '@/src/lib/auth-error-codes';
import type { FieldErrorMap } from '@/src/lib/form-errors';
import { isEgyptGovernorate } from '@/src/lib/location-labels';
import { LOCATION_PICK_MODES } from '@/src/lib/location-search';
import { numericInput } from '@/src/lib/numeric-input';
import type { TalentBasicsDraft } from '@/src/lib/onboarding-progress';
import { phoneInputToE164 } from '@/src/lib/phone-input';
import { referralDraftValue } from '@/src/lib/referral-signup';
import {
  TALENT_BASICS_FIELDS,
  initialDisplayName,
  latestAdultDob,
  talentBasicsIssues,
  type TalentBasicsField,
} from '@/src/lib/talent-setup-form';
import { valueLabelKey } from '@/src/lib/value-lists';
import { ReferralCodeField } from '@/src/screens/auth/ReferralCodeField';
import { useReferralField } from '@/src/screens/auth/useReferralField';
import { LocationField } from '@/src/screens/location/LocationField';
import { SetupFieldSet, SetupScreen } from '@/src/screens/setup/SetupParts';
import type { Gender } from '@/src/shared/enums';
import { getFunnel, patchFunnel } from '@/src/store/funnel';
import { NUMBER_KEYBOARD } from '@/src/design/number-keyboard';

// =============================================================================
// Talent setup, step 1 — "Your talent profile" (the design's talentSetup).
// -----------------------------------------------------------------------------
// Display name, date of birth (18+), gender, governorate / city, mobile
// number, height and the playing age range, as the design draws it, and
// last Referral code (optional), then Continue. Every answer is kept in the setup draft as it is typed, so a
// relaunch restores it. Continue checks every field (each error under its
// own field), saves the mobile number (PUT /me/phone: a taken number must be
// fixable here), then goes on to the categories, where the profile is made.
//
// The referral code starts from the sign-up draft or a pending invite link
// and is kept in the sign-up draft. This step sends nothing with it: the
// categories step sends it with POST /auth/account-type just before it
// creates the profile (useProfileReferral), and a refusal is said under the
// field there. An empty field sends nothing.
//
// Nothing is behind this step (the account and its type exist), so the way
// out is Sign out, as on Choose your account.
// =============================================================================

const GENDER_OPTIONS = ['FEMALE', 'MALE'] as const satisfies readonly Gender[];
const NAME_MAX = 80;

interface BasicsStepProps {
  draft: TalentBasicsDraft;
  onChange: (next: TalentBasicsDraft) => void;
  onDone: () => void;
  onSignOut: () => void;
}

export function BasicsStep({ draft, onChange, onDone, onSignOut }: BasicsStepProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'ar';
  const toast = useToast();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [saving, setSaving] = useState(false);
  const patch = <K extends keyof TalentBasicsDraft>(key: K, value: TalentBasicsDraft[K]) =>
    onChange({ ...draft, [key]: value });

  // The display name starts from the sign-up name, once, when none was typed.
  const draftRef = useRef(draft);
  useEffect(() => {
    draftRef.current = draft;
  });
  useEffect(() => {
    if (draftRef.current.displayName) return;
    let cancelled = false;
    void getFunnel().then((funnel) => {
      const name = initialDisplayName(funnel);
      if (!cancelled && name && !draftRef.current.displayName) {
        onChange({ ...draftRef.current, displayName: name });
      }
    });
    return () => {
      cancelled = true;
    };
    // Once, on arrival: later edits are the user's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Talent only, as this whole step is; always shown here.
  const referral = useReferralField({ isTalent: true, alwaysForTalent: true, lang, persistToDraft: true });

  const issues = talentBasicsIssues(draft);
  const errors: FieldErrorMap<TalentBasicsField> = {};
  for (const field of TALENT_BASICS_FIELDS) {
    const key = issues[field];
    if (key) errors[field] = t(key);
  }
  const form = useFormErrors({
    order: TALENT_BASICS_FIELDS,
    errors,
    values: {
      displayName: draft.displayName,
      dob: draft.dob,
      gender: draft.gender,
      governorate: draft.governorate,
      phone: draft.phone,
      heightCm: draft.heightCm,
      playingAge: `${draft.playingAgeMin}-${draft.playingAgeMax}`,
    },
    scrollRef,
  });

  const onContinue = async () => {
    if (saving || !referral.ready) return;
    // Both checked at once, so every error shows; each under its own field.
    const fieldsOk = form.validate();
    if (!referral.validateForSubmit() || !fieldsOk) return;
    setSaving(true);
    try {
      // The field keeps the draft a moment behind typing: the categories
      // step must read this code, so write it now.
      await patchFunnel({ referralCode: referralDraftValue(referral.value, referral.edited()) });
      await setPhone({ phone: phoneInputToE164(draft.phone)! });
      onDone();
    } catch (err) {
      // A taken or refused number is the field's; a failed request is not
      // (it would block Continue until the number changed).
      const placed = phoneSaveErrorPlacement(err);
      if ('field' in placed) form.showServerErrors({ fields: { phone: t(placed.field) }, message: null });
      else toast.showError(t(placed.message), { id: 'setup-basics' });
    } finally {
      setSaving(false);
    }
  };

  const genderError = form.errorFor('gender');

  return (
    <SetupScreen
      title={t('setup.basics.title')}
      scrollRef={scrollRef}
      actions={
        <Button
          variant="secondary"
          size="sm"
          label={t('common.signOut')}
          onPress={onSignOut}
        />
      }
    >
      <Input
        // The end-to-end flows find these fields by id: each label reads the
        // same as its control (e2e/README.md).
        testID="setup-display-name"
        label={t('setup.basics.displayName')}
        value={draft.displayName}
        onChangeText={(v) => patch('displayName', v)}
        ref={form.inputRef('displayName')}
        onBlur={() => form.blur('displayName')}
        error={form.errorFor('displayName')}
        maxLength={NAME_MAX}
        autoCapitalize="words"
        textContentType="nickname"
      />

      {/* The server needs the date of birth: the age is worked out from it.
          No date under 18 can be picked. */}
      <View ref={form.fieldRef('dob')} collapsable={false}>
        <DateField
          label={t('setup.basics.dob')}
          placeholder={t('setup.basics.dobPlaceholder')}
          value={draft.dob ? `${draft.dob}T00:00:00.000Z` : null}
          onChange={(iso) => patch('dob', iso.slice(0, 10))}
          error={form.errorFor('dob')}
          maxDate={latestAdultDob()}
          testID="setup-dob"
        />
      </View>

      <View ref={form.fieldRef('gender')} collapsable={false} style={{ gap: 6 }}>
        <Text variant="subhead" tone="secondary">
          {t('setup.basics.gender')}
        </Text>
        <Segment<Gender>
          value={draft.gender as Gender | null}
          onChange={(g) => patch('gender', g)}
          options={GENDER_OPTIONS.map((g) => ({ value: g, label: t(valueLabelKey('gender', g)) }))}
        />
        {genderError ? <FieldError ref={form.errorRef('gender')} message={genderError} /> : null}
      </View>

      <View ref={form.fieldRef('governorate')} collapsable={false}>
        <LocationField
          mode={LOCATION_PICK_MODES.CITY}
          label={t('setup.basics.place')}
          value={
            isEgyptGovernorate(draft.governorate)
              ? { governorate: draft.governorate, city: draft.city }
              : null
          }
          onChange={(picked) =>
            onChange({ ...draft, governorate: picked.governorate, city: picked.city })
          }
          error={form.errorFor('governorate')}
          testID="setup-location"
        />
      </View>

      <PhoneField
        ref={form.inputRef('phone')}
        value={draft.phone}
        onChange={(digits) => patch('phone', digits)}
        onBlur={() => form.blur('phone')}
        error={form.errorFor('phone')}
      />

      <Input
        label={t('setup.basics.height')}
        value={draft.heightCm}
        onChangeText={(v) => patch('heightCm', numericInput(v, 3))}
        ref={form.inputRef('heightCm')}
        onBlur={() => form.blur('heightCm')}
        error={form.errorFor('heightCm')}
        keyboardType={NUMBER_KEYBOARD}
        maxLength={3}
      />

      <SetupFieldSet
        legend={t('setup.basics.playingAge')}
        error={form.errorFor('playingAge')}
        fieldRef={form.fieldRef('playingAge')}
        errorRef={form.errorRef('playingAge')}
      >
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}>
            <Input
              label={t('setup.basics.from')}
              accessibilityLabel={`${t('setup.basics.playingAge')}, ${t('setup.basics.from')}`}
              value={draft.playingAgeMin}
              onChangeText={(v) => patch('playingAgeMin', numericInput(v, 2))}
              onBlur={() => form.blur('playingAge')}
              keyboardType={NUMBER_KEYBOARD}
              maxLength={2}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Input
              label={t('setup.basics.to')}
              accessibilityLabel={`${t('setup.basics.playingAge')}, ${t('setup.basics.to')}`}
              value={draft.playingAgeMax}
              onChangeText={(v) => patch('playingAgeMax', numericInput(v, 2))}
              onBlur={() => form.blur('playingAge')}
              keyboardType={NUMBER_KEYBOARD}
              maxLength={2}
            />
          </View>
        </View>
      </SetupFieldSet>

      <ReferralCodeField field={referral} disabled={saving} />

      <FormMessage ref={form.messageRef()} message={form.message} />
      <Button
        label={t('common.continue')}
        variant="primary"
        size="lg"
        fullWidth
        loading={saving}
        onPress={() => void onContinue()}
      />
    </SetupScreen>
  );
}
