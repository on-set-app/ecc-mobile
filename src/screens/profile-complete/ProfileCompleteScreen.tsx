import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';

import {
  Button,
  Chip,
  FormMessage,
  Input,
  NativeHeader,
  ProgressBar,
  Stack,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { WithPageIllustration } from '@/src/design/illustrations/PageIllustration';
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
import { numericInput } from '@/src/lib/numeric-input';
import { safeBack } from '@/src/lib/safe-back';
import { redactedFields } from '@/src/lib/redaction-notice';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import { signOutToWelcome } from '@/src/lib/sign-out';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { UpdateTalentProfileInput } from '@/src/shared/dto/talent';
import {
  BloodTypeValues,
  ClothingSizeValues,
  EducationLevelValues,
  EyeColorValues,
  EyewearValues,
  HairColorValues,
  HairLengthValues,
  HairTextureValues,
  MaritalStatusValues,
  SkinToneValues,
  TravelReadinessValues,
} from '@/src/shared/enums';
import {
  FEAR_CHIPS,
  FEAR_CHIP_LABELS_EN,
  LOOK_CHANGE_CHIPS,
  LOOK_CHANGE_CHIP_LABELS_EN,
  type FearChip,
  type LookChangeChip,
} from '@/src/shared/taxonomy/attributes';

import {
  EnumChipRow,
  EnumSegmentRow,
  HubAccordion,
  MultiChipRow,
  ToggleRow,
} from './HubFields';
import { TALENT_BIO_MAX } from '@/src/shared/constants/talent';
import {
  HUB_G1_TOTAL,
  HUB_SOCIAL_LABELS_EN,
  HUB_SOCIAL_LABEL_KEYS,
  SHOE_SIZE_MAX,
  SHOE_SIZE_MIN,
  buildHubPatch,
  countHubFields,
  hubApplicability,
  hubFormFromProfile,
  hubG2Total,
  invalidHubSocialPlatforms,
  isShoeSizeInvalid,
  toggleChip,
  type HubFormState,
} from './hub-form';
import {
  BLOOD_TYPE_LABELS,
  EDUCATION_LEVEL_LABELS_EN,
  EVENT_CHIPS,
  EYE_COLOR_LABELS_EN,
  EYEWEAR_LABELS_EN,
  FEAR_KEY,
  HAIR_COLOR_LABELS_EN,
  HAIR_LENGTH_LABELS_EN,
  HAIR_TEXTURE_LABELS_EN,
  LOOK_KEY,
  MARITAL_STATUS_LABELS_EN,
  SKIN_TONE_LABELS_EN,
  TRAVEL_READINESS_LABELS_EN,
} from './labels';

// =============================================================================
// /profile-complete — the "Complete your profile" hub (ON-SET Phase 4 §1.1).
// -----------------------------------------------------------------------------
// ON-SET 2: native bar (Back, title, Save trailing as text). Content leads
// with the completeness line + bar + the "all optional" footnote, then the
// look-change card (the user acts on it), then two accordions (G1 contact &
// bio, G2 appearance & details) with a plain "n of N" per group.
// Save = single PATCH /v1/talents/me carrying ONLY changed fields; hub
// socials merge-preserve every non-IG/TikTok/WEBSITE platform.
// =============================================================================

/** The fields this form can flag, in screen order (round 4, F). */
const HUB_FIELDS = ['instagram', 'tiktok', 'other', 'shoeSizeEu'] as const;

type HubField = (typeof HUB_FIELDS)[number];

/** The hub field each social slot is typed into. */
const HUB_SOCIAL_FIELD = {
  INSTAGRAM: 'instagram',
  TIKTOK: 'tiktok',
  WEBSITE: 'other',
} as const satisfies Record<string, HubField>;

/** The bio box fits about five lines before it scrolls. */
const BIO_MIN_HEIGHT = 120;

export function ProfileCompleteScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [profile, setProfile] = useState<TalentPublicView | null>(null);
  const [form, setForm] = useState<HubFormState | null>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  // Loaded once on mount; state is set only in the request's callbacks.
  useEffect(() => {
    let cancelled = false;
    getOwnTalentProfile()
      .then((p) => {
        if (cancelled) return;
        setProfile(p);
        setForm(hubFormFromProfile(p));
        setLoadError(null);
      })
      .catch(async (err: unknown) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          await signOutToWelcome(router);
          return;
        }
        setLoadError(apiErrorCopy(err, t, { fallbackKey: 'profile.errors.load' }));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [router, t]);

  const set = useCallback(
    <K extends keyof HubFormState>(key: K, value: HubFormState[K]) => {
      setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
    },
    [],
  );

  /**
   * Functional variant for values derived from the CURRENT form (chip
   * multi-selects). Deriving from the closed-over `form` loses the first of
   * two taps in the same commit window (review finding).
   */
  const update = useCallback(
    (fn: (prev: HubFormState) => HubFormState) => {
      setForm((prev) => (prev ? fn(prev) : prev));
    },
    [],
  );

  // Applicability drives BOTH what renders and what the denominator counts —
  // one predicate, so a non-actor sees "21 of 21" and not "21 of 22".
  const applies = useMemo(
    () => (profile ? hubApplicability(profile) : { unionMember: false }),
    [profile],
  );

  const counts = useMemo(
    () => (form ? countHubFields(form, applies) : { g1: 0, g2: 0, total: 0 }),
    [form, applies],
  );

  // Round 4 (F): each problem under its field — checked when the field is
  // left, all at once on Save — instead of a toast per reason.
  const fieldErrors = ((): FieldErrorMap<HubField> => {
    if (!form) return {};
    const out: FieldErrorMap<HubField> = {};
    if (isShoeSizeInvalid(form.shoeSizeEu)) {
      out.shoeSizeEu = t('hub.errors.shoeRange', {
        defaultValue: 'Shoe size must be between {{min}} and {{max}} (EU).',
        min: SHOE_SIZE_MIN,
        max: SHOE_SIZE_MAX,
      });
    }
    for (const platform of invalidHubSocialPlatforms(form)) {
      out[HUB_SOCIAL_FIELD[platform]] = t('profile.errors.socialInvalid', {
        defaultValue: '{{platform}}: enter a handle or a valid link.',
        // The hub's OWN field label ("Other profile"), not the platform
        // name ("Website") the user never saw.
        platform: t(HUB_SOCIAL_LABEL_KEYS[platform], {
          defaultValue: HUB_SOCIAL_LABELS_EN[platform],
        }),
      });
    }
    return out;
  })();
  const formErrors = useFormErrors({
    order: HUB_FIELDS,
    errors: fieldErrors,
    values: form ?? undefined,
    scrollRef,
  });

  const yesLabel = t('hub.answer.yes', { defaultValue: 'Yes' });
  const noLabel = t('hub.answer.no', { defaultValue: 'No' });

  const goGallery = useCallback(() => {
    router.push({ pathname: '/profile-edit', params: { section: 'gallery' } } as never);
  }, [router]);

  /** i18n enum-option label with the plan §4 EN copy as fallback. */
  const opt = useCallback(
    (enumName: string, value: string, fallback: string) =>
      t(`hub.opt.${enumName}.${value}`, { defaultValue: fallback }),
    [t],
  );

  // Chip locale keys use a stable per-chip slug (labels.ts), never the
  // taxonomy array index — reordering the taxonomy must not relabel chips.
  const fearLabel = useCallback(
    (chip: FearChip) =>
      t(`hub.opt.fears.${FEAR_KEY[chip]}`, {
        defaultValue: lang === 'en' ? FEAR_CHIP_LABELS_EN[chip] : chip,
      }),
    [t, lang],
  );

  const lookLabel = useCallback(
    (chip: LookChangeChip) =>
      t(`hub.opt.look.${LOOK_KEY[chip]}`, {
        defaultValue: lang === 'en' ? LOOK_CHANGE_CHIP_LABELS_EN[chip] : chip,
      }),
    [t, lang],
  );

  const onSave = async () => {
    if (saving || !form || !profile) return;
    if (!formErrors.validate()) return;

    setSaving(true);
    try {
      // Re-read immediately before patching: socialLinks is a full-array
      // replace, so hub slots must merge over the FRESH list or a link added
      // from profile-edit meanwhile is deleted on save (review finding).
      const fresh = await getOwnTalentProfile();
      const { payload, hasChanges } = buildHubPatch(profile, form, fresh.socialLinks);
      // Nothing to send — leave without claiming a save happened.
      if (!hasChanges) {
        safeBack(router, '/');
        return;
      }
      const parsed = UpdateTalentProfileInput.safeParse(payload);
      if (!parsed.success) {
        const { fields, orphans } = issuesToFieldErrors(parsed.error.issues, t, {
          fields: HUB_FIELDS,
        });
        formErrors.showServerErrors({ fields, message: orphanMessage(orphans) });
        return;
      }
      const saved = await updateTalentProfile(parsed.data);
      // Contact details in the bio are hidden until a booking is accepted —
      // say so rather than a bare "Saved" (QA 2026-11-02).
      if (redactedFields({ bio: parsed.data.bio }, { bio: saved.bio }).length > 0) {
        toast.showInfo(t('profile.redactedOnSave'));
      } else {
        toast.showSuccess(t('profile.saveSuccess', { defaultValue: 'Profile saved.' }));
      }
      safeBack(router, '/');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await signOutToWelcome(router);
        return;
      }
      const mapped =
        err instanceof ApiError ? serverErrorToFormErrors(err, t, { fields: HUB_FIELDS }) : null;
      if (mapped) {
        formErrors.showServerErrors(mapped);
        return;
      }
      toast.showServerError(apiErrorCopy(err, t, { fallbackKey: 'profile.errors.save' }));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('hub.title', { defaultValue: 'Complete your profile' })} />
        <View style={styles.center}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (loadError || !form || !profile) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <NativeHeader title={t('hub.title', { defaultValue: 'Complete your profile' })} />
        <View style={[styles.center, { paddingHorizontal: space[4] }]}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="headline" align="center">
              {t('profile.errors.title')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {loadError}
            </Text>
            <Button
              label={t('common.back')}
              variant="secondary"
              size="md"
              onPress={() => safeBack(router, '/')}
            />
          </Stack>
        </View>
      </View>
    );
  }

  const g2Total = hubG2Total(applies);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Pushed form: native bar with Back and the verb trailing (plain
          text, not a filled button in the bar). */}
      <NativeHeader
        title={t('hub.title', { defaultValue: 'Complete your profile' })}
        rightAction={{
          label: t('hub.save', { defaultValue: 'Save' }),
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
          contentContainerStyle={{
            paddingHorizontal: space[4],
            paddingTop: space[4],
            paddingBottom: space[16],
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={6}>
            {/* A refusal tied to no field, under the Save it answers. */}
            <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
            {/* Lead with the answer: one number for "how complete" — the
                server's score, the same one the profile card and ring show —
                and the promise as a footnote under it (no boxed note). */}
            <WithPageIllustration kind="comp-card">
              <Stack gap={2}>
                <Text variant="headline">
                  {t('profile.complete.headline', {
                    defaultValue: 'Portfolio is {{n}}% complete',
                    n: profile.completeness,
                  })}
                </Text>
                <ProgressBar value={profile.completeness} max={100} height={6} />
                <Text variant="footnote" tone="secondary">
                  {t('hub.note', {
                    defaultValue:
                      'All optional — the more you complete, the more opportunities you appear in',
                  })}
                </Text>
              </Stack>
            </WithPageIllustration>

            {/* Look-change prompt — a card because the user acts on it:
                every chip routes to the gallery. */}
            <Surface padding={4}>
              <Stack gap={3}>
                <Stack gap={1}>
                  <Text variant="headline">
                    {t('hub.event.title', { defaultValue: 'Has your look changed?' })}
                  </Text>
                  <Text variant="footnote" tone="secondary">
                    {t('hub.event.body', {
                      defaultValue: 'If any of these happened, update your photos now',
                    })}
                  </Text>
                </Stack>
                <View style={styles.chipWrap}>
                  {EVENT_CHIPS.map((chip) => (
                    <Chip
                      key={chip.key}
                      label={t(chip.key, { defaultValue: chip.defaultEn })}
                      size="sm"
                      onPress={goGallery}
                    />
                  ))}
                </View>
              </Stack>
            </Surface>

              {/* G1 — contact & bio. */}
              <HubAccordion
                title={t('hub.g1', { defaultValue: 'Contact & bio' })}
                filled={counts.g1}
                total={HUB_G1_TOTAL}
                initiallyOpen
                reveals={formErrors.reveals}
                errorInside={Boolean(
                  formErrors.errorFor('instagram') ||
                    formErrors.errorFor('tiktok') ||
                    formErrors.errorFor('other'),
                )}
              >
                <BioField value={form.bio} onChange={(v) => set('bio', v)} />
                <Text variant="footnote" tone="secondary">
                  {t('profile.social.hiddenUntilBooking')}
                </Text>
                <Input
                  label={t('hub.field.instagram', { defaultValue: 'Instagram' })}
                  value={form.instagram}
                  onChangeText={(v) => set('instagram', v)}
                  ref={formErrors.inputRef('instagram')}
                  onBlur={() => formErrors.blur('instagram')}
                  error={formErrors.errorFor('instagram')}
                  placeholder="@username"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.ltrInput}
                />
                <Input
                  label={t('hub.field.tiktok', { defaultValue: 'TikTok' })}
                  value={form.tiktok}
                  onChangeText={(v) => set('tiktok', v)}
                  ref={formErrors.inputRef('tiktok')}
                  onBlur={() => formErrors.blur('tiktok')}
                  error={formErrors.errorFor('tiktok')}
                  placeholder="@username"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.ltrInput}
                />
                <Input
                  label={t('hub.field.other', { defaultValue: 'Other profile' })}
                  value={form.other}
                  onChangeText={(v) => set('other', v)}
                  ref={formErrors.inputRef('other')}
                  onBlur={() => formErrors.blur('other')}
                  error={formErrors.errorFor('other')}
                  placeholder="https://…"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={styles.ltrInput}
                />
              </HubAccordion>

              {/* G2 — appearance & details, plan §4 order. */}
              <HubAccordion
                title={t('hub.g2', { defaultValue: 'Appearance & details' })}
                filled={counts.g2}
                total={g2Total}
                reveals={formErrors.reveals}
                errorInside={Boolean(formErrors.errorFor('shoeSizeEu'))}
              >
                <EnumChipRow
                  label={t('hub.field.skinTone', { defaultValue: 'Skin tone' })}
                  values={SkinToneValues}
                  value={form.skinTone}
                  onSelect={(v) => set('skinTone', v)}
                  labelFor={(v) => opt('skinTone', v, SKIN_TONE_LABELS_EN[v])}
                />
                <EnumChipRow
                  label={t('hub.field.clothingSize', { defaultValue: 'Clothing size' })}
                  values={ClothingSizeValues}
                  value={form.clothingSize}
                  onSelect={(v) => set('clothingSize', v)}
                  // XS…XXL are universal LTR labels — never localized.
                  labelFor={(v) => v}
                  ltrLabels
                />
                <Input
                  label={t('hub.field.shoeSizeEu', { defaultValue: 'Shoe size (EU)' })}
                  value={form.shoeSizeEu}
                  onChangeText={(v) => set('shoeSizeEu', numericInput(v))}
                  keyboardType="number-pad"
                  maxLength={2}
                  ref={formErrors.inputRef('shoeSizeEu')}
                  onBlur={() => formErrors.blur('shoeSizeEu')}
                  error={formErrors.errorFor('shoeSizeEu')}
                  style={styles.ltrInput}
                />
                <EnumChipRow
                  label={t('hub.field.hairColor', { defaultValue: 'Hair colour' })}
                  values={HairColorValues}
                  value={form.hairColor}
                  onSelect={(v) => set('hairColor', v)}
                  labelFor={(v) => opt('hairColor', v, HAIR_COLOR_LABELS_EN[v])}
                />
                <EnumChipRow
                  label={t('hub.field.hairTexture', { defaultValue: 'Hair type' })}
                  values={HairTextureValues}
                  value={form.hairTexture}
                  onSelect={(v) => set('hairTexture', v)}
                  labelFor={(v) => opt('hairTexture', v, HAIR_TEXTURE_LABELS_EN[v])}
                />
                <EnumSegmentRow
                  label={t('hub.field.hairLength', { defaultValue: 'Hair length' })}
                  values={HairLengthValues}
                  value={form.hairLength}
                  onChange={(v) => set('hairLength', v)}
                  labelFor={(v) => opt('hairLength', v, HAIR_LENGTH_LABELS_EN[v])}
                />
                <EnumChipRow
                  label={t('hub.field.eyeColor', { defaultValue: 'Eye colour' })}
                  values={EyeColorValues}
                  value={form.eyeColor}
                  onSelect={(v) => set('eyeColor', v)}
                  labelFor={(v) => opt('eyeColor', v, EYE_COLOR_LABELS_EN[v])}
                />
                <Stack gap={3}>
                  <ToggleRow
                    label={t('hub.field.tattoo', { defaultValue: 'Tattoo' })}
                    value={form.hasTattoo}
                    onChange={(v) => set('hasTattoo', v)}
                    yesLabel={yesLabel}
                    noLabel={noLabel}
                  />
                  {form.hasTattoo === true ? (
                    <Input
                      label={t('hub.field.tattooLocation', { defaultValue: 'Location on body' })}
                      value={form.tattooLocation}
                      onChangeText={(v) => set('tattooLocation', v)}
                      maxLength={80}
                    />
                  ) : null}
                </Stack>
                <MultiChipRow
                  label={t('hub.field.lookChanges', {
                    defaultValue: 'Open to changing my look?',
                  })}
                  values={LOOK_CHANGE_CHIPS}
                  selected={form.lookChanges}
                  onToggle={(chip) =>
                    update((prev) => ({
                      ...prev,
                      lookChanges: toggleChip(LOOK_CHANGE_CHIPS, prev.lookChanges, chip),
                    }))
                  }
                  labelFor={lookLabel}
                />
                <EnumSegmentRow
                  label={t('hub.field.travelReadiness', { defaultValue: 'Travel readiness' })}
                  values={TravelReadinessValues}
                  value={form.travelReadiness}
                  onChange={(v) => set('travelReadiness', v)}
                  labelFor={(v) => opt('travelReadiness', v, TRAVEL_READINESS_LABELS_EN[v])}
                />
                <Input
                  label={t('hub.field.allergies', {
                    defaultValue: 'Allergies or health limits',
                  })}
                  value={form.allergies}
                  onChangeText={(v) => set('allergies', v)}
                  maxLength={200}
                />
                <ToggleRow
                  label={t('hub.field.braces', { defaultValue: 'Dental braces' })}
                  value={form.hasBraces}
                  onChange={(v) => set('hasBraces', v)}
                  yesLabel={yesLabel}
                  noLabel={noLabel}
                />
                <EnumSegmentRow
                  label={t('hub.field.eyewear', { defaultValue: 'Glasses or lenses' })}
                  values={EyewearValues}
                  value={form.eyewear}
                  onChange={(v) => set('eyewear', v)}
                  labelFor={(v) => opt('eyewear', v, EYEWEAR_LABELS_EN[v])}
                />
                {/* Union membership only makes sense for actors (plan §1.1) —
                    `applies` is the same predicate the counts use. */}
                {applies.unionMember ? (
                  <ToggleRow
                    label={t('hub.field.union', { defaultValue: "Actors' union member" })}
                    value={form.isUnionMember}
                    onChange={(v) => set('isUnionMember', v)}
                    yesLabel={yesLabel}
                    noLabel={noLabel}
                  />
                ) : null}
                <ToggleRow
                  label={t('hub.field.passport', { defaultValue: 'Valid passport' })}
                  value={form.hasPassport}
                  onChange={(v) => set('hasPassport', v)}
                  yesLabel={yesLabel}
                  noLabel={noLabel}
                />
                <MultiChipRow
                  label={t('hub.field.fears', { defaultValue: 'Fears' })}
                  helper={t('hub.field.fearsHelper', {
                    defaultValue: 'Helps us match you safely',
                  })}
                  values={FEAR_CHIPS}
                  selected={form.fears}
                  onToggle={(chip) =>
                    update((prev) => ({
                      ...prev,
                      fears: toggleChip(FEAR_CHIPS, prev.fears, chip),
                    }))
                  }
                  labelFor={fearLabel}
                />
                <Input
                  label={t('hub.field.scars', {
                    defaultValue: 'Scars or distinctive marks',
                  })}
                  value={form.scars}
                  onChangeText={(v) => set('scars', v)}
                  maxLength={200}
                />
                <EnumChipRow
                  label={t('hub.field.bloodType', { defaultValue: 'Blood type' })}
                  values={BloodTypeValues}
                  value={form.bloodType}
                  onSelect={(v) => set('bloodType', v)}
                  // Verbatim LTR in both languages (plan §4).
                  labelFor={(v) => BLOOD_TYPE_LABELS[v]}
                  ltrLabels
                />
                <EnumSegmentRow
                  label={t('hub.field.maritalStatus', { defaultValue: 'Marital status' })}
                  values={MaritalStatusValues}
                  value={form.maritalStatus}
                  onChange={(v) => set('maritalStatus', v)}
                  labelFor={(v) => opt('maritalStatus', v, MARITAL_STATUS_LABELS_EN[v])}
                />
                <EnumChipRow
                  label={t('hub.field.educationLevel', { defaultValue: 'Education' })}
                  values={EducationLevelValues}
                  value={form.educationLevel}
                  onSelect={(v) => set('educationLevel', v)}
                  labelFor={(v) => opt('educationLevel', v, EDUCATION_LEVEL_LABELS_EN[v])}
                />
              </HubAccordion>
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

// -----------------------------------------------------------------------------
// BioField — textarea with the live LTR "N / 500" counter at the logical
// end of the label row. T-12: the counter used to measure against a soft
// 150 that nothing enforced, so a saved 379-character bio rendered in red
// as "379 / 150" with no error and saved anyway.
// -----------------------------------------------------------------------------
function BioField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  const over = value.length >= TALENT_BIO_MAX;
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: space[3],
        }}
      >
        <Text variant="subhead" tone="secondary">
          {t('hub.field.bio', { defaultValue: 'Short bio' })}
        </Text>
        <Text
          variant="footnote"
          tone={over ? 'danger' : 'secondary'}
          tabular
          style={{ writingDirection: 'ltr' }}
        >
          {`${value.length} / ${TALENT_BIO_MAX}`}
        </Text>
      </View>
      <Input
        value={value}
        onChangeText={(v) => onChange(v.slice(0, TALENT_BIO_MAX))}
        placeholder={t('wizard.bio.placeholder')}
        accessibilityLabel={t('hub.field.bio', { defaultValue: 'Short bio' })}
        multiline
        maxLength={TALENT_BIO_MAX}
        style={{ minHeight: BIO_MIN_HEIGHT }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  // `writingDirection` alone makes the LTR island (same as the shared Input
  // "+20" prefix). A physical `textAlign: 'left'` would be rewritten to
  // `right` by RN's forceRTL swap — the opposite of the intent.
  ltrInput: { writingDirection: 'ltr' },
});
