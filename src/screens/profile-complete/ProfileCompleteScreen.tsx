import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BackLink,
  Button,
  Chip,
  Input,
  ProgressBar,
  Stack,
  Surface,
  Text,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { cairoFontByWeight, space, typography } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { safeBack } from '@/src/lib/safe-back';
import { redactedFields } from '@/src/lib/redaction-notice';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import { formatZodIssues } from '@/src/lib/zod-i18n';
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
import { clearSession } from '@/src/store/session';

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
// Look-change event card → info note → real n/22 progress → two accordions
// (G1 contact & bio, G2 appearance & details) with per-group filled badges.
// Save = single PATCH /v1/talents/me carrying ONLY changed fields; hub
// socials merge-preserve every non-IG/TikTok/WEBSITE platform.
// =============================================================================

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
          await clearSession();
          router.replace('/welcome');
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

    const reasons: string[] = [];
    if (isShoeSizeInvalid(form.shoeSizeEu)) {
      reasons.push(
        t('hub.errors.shoeRange', {
          defaultValue: 'Shoe size must be between {{min}} and {{max}} (EU).',
          min: SHOE_SIZE_MIN,
          max: SHOE_SIZE_MAX,
        }),
      );
    }
    for (const platform of invalidHubSocialPlatforms(form)) {
      reasons.push(
        t('profile.errors.socialInvalid', {
          defaultValue: '{{platform}}: enter a handle or a valid link.',
          // The hub's OWN field label ("Other profile"), not the platform
          // name ("Website") the user never saw.
          platform: t(HUB_SOCIAL_LABEL_KEYS[platform], {
            defaultValue: HUB_SOCIAL_LABELS_EN[platform],
          }),
        }),
      );
    }
    if (reasons.length > 0) {
      toast.showErrors(reasons);
      return;
    }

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
        toast.showErrors(formatZodIssues(parsed.error.issues, t));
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
        await clearSession();
        router.replace('/welcome');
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
        <View style={styles.center}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  if (loadError || !form || !profile) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={[styles.center, { paddingHorizontal: space[5] }]}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {t('profile.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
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
      <SafeAreaView style={{ flex: 1 }}>
        {/* Top bar — Back / title / primary Save. */}
        <View style={styles.topBar}>
          <BackLink onPress={() => safeBack(router, '/')} />
          <Text variant="label" tone="primary" weight="600" style={{ flex: 1 }} align="center">
            {t('hub.title', { defaultValue: 'Complete your profile' })}
          </Text>
          <Button
            label={t('hub.save', { defaultValue: 'Save' })}
            variant="primary"
            size="sm"
            loading={saving}
            disabled={saving}
            onPress={onSave}
          />
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
        >
          <ScrollView
            contentContainerStyle={{ paddingHorizontal: space[5], paddingBottom: space[16] }}
            keyboardShouldPersistTaps="handled"
          >
            <Stack gap={4}>
              {/* Look-change event card — every chip routes to the gallery. */}
              <Surface padding={4} radiusKey="lg" variant="outlined">
                <Stack gap={2}>
                  <Text variant="body" tone="primary" weight="700">
                    {t('hub.event.title', { defaultValue: 'Has your look changed?' })}
                  </Text>
                  <Text variant="caption" tone="secondary">
                    {t('hub.event.body', {
                      defaultValue: 'If any of these happened, update your photos now',
                    })}
                  </Text>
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

              {/* Info note. */}
              <Surface padding={3} radiusKey="md" variant="outlined">
                <Text variant="caption" tone="secondary">
                  {t('hub.note', {
                    defaultValue:
                      'All optional — the more you complete, the more opportunities you appear in',
                  })}
                </Text>
              </Surface>

              {/* One number for "how complete": the server's score, the same
                  one the profile's card and ring show (QA: this said "9 of 30
                  fields" next to "62% complete"). Section counts below stay
                  — they answer "what's left in here", not "how complete". */}
              {profile ? (
                <Stack gap={2}>
                  <Text variant="label" tone="secondary">
                    {t('profile.complete.headline', {
                      defaultValue: 'Portfolio is {{n}}% complete',
                      n: profile.completeness,
                    })}
                  </Text>
                  <ProgressBar value={profile.completeness} max={100} height={6} />
                </Stack>
              ) : null}

              {/* G1 — contact & bio. */}
              <HubAccordion
                title={t('hub.g1', { defaultValue: 'Contact & bio' })}
                filled={counts.g1}
                total={HUB_G1_TOTAL}
                initiallyOpen
              >
                <BioField value={form.bio} onChange={(v) => set('bio', v)} />
                <Text variant="bodySm" tone="secondary">
                  {t('profile.social.hiddenUntilBooking')}
                </Text>
                <Input
                  label={t('hub.field.instagram', { defaultValue: 'Instagram' })}
                  value={form.instagram}
                  onChangeText={(v) => set('instagram', v)}
                  placeholder="@username"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.ltrInput}
                />
                <Input
                  label={t('hub.field.tiktok', { defaultValue: 'TikTok' })}
                  value={form.tiktok}
                  onChangeText={(v) => set('tiktok', v)}
                  placeholder="@username"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={styles.ltrInput}
                />
                <Input
                  label={t('hub.field.other', { defaultValue: 'Other profile' })}
                  value={form.other}
                  onChangeText={(v) => set('other', v)}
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
                  onChangeText={(v) => set('shoeSizeEu', v.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  maxLength={2}
                  error={
                    isShoeSizeInvalid(form.shoeSizeEu)
                      ? t('hub.errors.shoeRange', {
                          defaultValue: 'Shoe size must be between {{min}} and {{max}} (EU).',
                          min: SHOE_SIZE_MIN,
                          max: SHOE_SIZE_MAX,
                        })
                      : undefined
                  }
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
      </SafeAreaView>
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
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const over = value.length >= TALENT_BIO_MAX;
  return (
    <View style={{ gap: space[2] }}>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: space[3],
        }}
      >
        <Text variant="label" tone="secondary">
          {t('hub.field.bio', { defaultValue: 'Short bio' })}
        </Text>
        <Text
          variant="caption"
          tone={over ? 'danger' : 'tertiary'}
          style={{ writingDirection: 'ltr' }}
        >
          {`${value.length} / ${TALENT_BIO_MAX}`}
        </Text>
      </View>
      <TextInput
        value={value}
        onChangeText={(v) => onChange(v.slice(0, TALENT_BIO_MAX))}
        placeholder={t('wizard.bio.placeholder')}
        placeholderTextColor={theme.text.tertiary}
        multiline
        maxLength={TALENT_BIO_MAX}
        textAlignVertical="top"
        style={{
          minHeight: 120,
          color: theme.text.primary,
          fontFamily: cairoFontByWeight['400'],
          fontSize: typography.scale.body.size,
          lineHeight: typography.scale.body.lineHeight,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space[3],
    paddingHorizontal: space[5],
    paddingTop: space[2],
    paddingBottom: space[3],
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  // `writingDirection` alone makes the LTR island (same as the shared Input
  // "+20" prefix). A physical `textAlign: 'left'` would be rewritten to
  // `right` by RN's forceRTL swap — the opposite of the intent.
  ltrInput: { writingDirection: 'ltr' },
});
