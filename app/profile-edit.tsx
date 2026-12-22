import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';

import {
  AvatarPicker,
  Button,
  Chip,
  FieldError,
  FormMessage,
  Input,
  ListGroup,
  ListRow,
  SheetHeader,
  OptionRow,
  Stack,
  Text,
  useConfirmSheet,
  withScreenConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { fontFamilyFor, radius, space, typography } from '@/src/design/tokens';
import { useFormErrors } from '@/src/design/use-form-errors';
import { inputTextAlign } from '@/src/i18n/direction';
import { useLayoutDirection } from '@/src/i18n/layout-direction-context';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import {
  issuesToFieldErrors,
  orphanMessage,
  serverErrorToFormErrors,
  type FieldErrorMap,
} from '@/src/lib/form-errors';
import { numericInput } from '@/src/lib/numeric-input';
import { knowsProfilePhase } from '@/src/lib/profile-view-model';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { skillPicksForSave } from '@/src/lib/skill-picks';
import { normalizeSocialInput, socialUrlToHandle } from '@/src/lib/social-links';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import { knowsProfileExtras, knowsValueLists, offeredValues, valueLabelKey } from '@/src/lib/value-lists';
import { PROFILE_DETAIL_EDITORS } from '@/src/lib/profile-edit-routes';
import { VoiceSampleCard } from '@/src/screens/talent-profile/VoiceSampleCard';
import type { MediaAssetView } from '@/src/shared/dto/media';
import { SkillsAccordion } from '@/src/screens/funnel/SkillsAccordion';
import { EditSection, FieldLabel } from '@/src/screens/profile-edit/EditSection';
import { ExternalCreditsEditor } from '@/src/screens/profile-edit/ExternalCreditsEditor';
import { GalleryManager } from '@/src/screens/profile-edit/GalleryManager';
import {
  SocialLinksEditor,
  emptySocialRaw,
  invalidSocialPlatforms,
  type SocialRawMap,
} from '@/src/screens/profile-edit/SocialLinksEditor';
import type {
  ExternalCreditView,
  SkillPick,
  SocialLink,
  TalentPublicView,
} from '@/src/shared/dto/talent';
import { UpdateTalentProfileInput } from '@/src/shared/dto/talent';
import { TALENT_BIO_MAX } from '@/src/shared/constants/talent';
import { SocialPlatformValues } from '@/src/shared/enums';
import { type Dialect } from '@/src/shared/enums';
import { toggleDialect } from '@/src/lib/dialect-sections';
import {
  DIALECT_LABEL_FAMILIES,
  DialectChecklist,
} from '@/src/screens/dialects/DialectChecklist';
import type { GenderIdentity } from '@/src/shared/enums';
import { genderOf, viewGenderIdentity } from '@/src/shared/enums/value-mapping';
import {
  canonicalLanguage,
  languageLabel,
  TALENT_LANGUAGES,
} from '@/src/shared/taxonomy/languages';
import { isEgyptGovernorate } from '@/src/lib/location-labels';
import { LOCATION_PICK_MODES, toLocationValue } from '@/src/lib/location-search';
import { LocationField } from '@/src/screens/location/LocationField';
import { redactedFields } from '@/src/lib/redaction-notice';
import { signOutToWelcome } from '@/src/lib/sign-out';


const HEIGHT_MIN = 100;
const HEIGHT_MAX = 230;
// Bounded viewport for the SkillsAccordion (it hosts its own ScrollView +
// sticky count bar, so it needs a fixed height inside this screen's scroll).
const SKILLS_ACCORDION_HEIGHT = 440;

interface FormState {
  displayName: string;
  bio: string;
  heightCm: string;
  openToTravel: boolean;
  /** Structured picks [{skill, level?}] — replaces the legacy free-text
   * skills chips (Phase 4). The server mirrors bare values into `skills`,
   * so the PATCH sends skillsDetailed ONLY. */
  skillsDetailed: SkillPick[];
  dialects: Dialect[];
  // QA 2026-11-02: set in onboarding and then never editable again.
  governorate: string;
  weightKg: string;
  languages: string[];
  /**
   * Null until known — the own-profile read may not carry it yet. The B3a
   * identity (Female, Male, Non-binary, Prefer not to say); an old OTHER
   * reads as Prefer not to say (value-mapping.ts).
   */
  gender: GenderIdentity | null;
  /** Tracked locally so AvatarPicker reflects newly uploaded photos
   * before the next /talents/me fetch lands. */
  photoUrl: string | null;
  /** Free-form text per platform (@handle / handle / URL) — normalized
   * to canonical URLs at save time. */
  socialRaw: SocialRawMap;
}

function fromProfile(p: TalentPublicView): FormState {
  const socialRaw = emptySocialRaw();
  for (const link of p.socialLinks) {
    socialRaw[link.platform] = socialUrlToHandle(link);
  }
  return {
    displayName: p.displayName,
    bio: p.bio ?? '',
    heightCm: p.heightCm !== null ? String(p.heightCm) : '',
    openToTravel: p.openToTravel,
    skillsDetailed: [...p.skillsDetailed],
    dialects: [...p.dialects],
    governorate: p.governorate,
    weightKg: p.weightKg !== null ? String(p.weightKg) : '',
    // Older rows carry codes ('ar') or odd casing; edit the canonical names.
    languages: [
      ...new Set(p.languages.map((l) => canonicalLanguage(l) ?? l)),
    ],
    gender: viewGenderIdentity(p),
    photoUrl: p.primaryPhotoUrl,
    socialRaw,
  };
}

/** Normalize the raw per-platform inputs into the wire socialLinks array
 * (canonical order, invalid/empty rows dropped — invalid rows block the
 * save separately via invalidSocialPlatforms). */
function toSocialLinks(raw: SocialRawMap): SocialLink[] {
  const links: SocialLink[] = [];
  for (const platform of SocialPlatformValues) {
    const value = raw[platform].trim();
    if (value.length === 0) continue;
    const url = normalizeSocialInput(platform, value);
    if (url !== null) links.push({ platform, url });
  }
  return links;
}

/** The fields this form can flag, in screen order (round 4, F). */
const PROFILE_EDIT_FIELDS = [
  'displayName',
  'heightCm',
  'weightKg',
  'socialLinks',
] as const;

type ProfileEditField = (typeof PROFILE_EDIT_FIELDS)[number];

const DISPLAY_NAME_MIN = 2;

/** A typed height outside the range the profile takes; empty is fine. */
function heightOutOfRange(value: string): boolean {
  if (value.trim() === '') return false;
  const cm = Number.parseInt(value, 10);
  return !Number.isFinite(cm) || cm < HEIGHT_MIN || cm > HEIGHT_MAX;
}

function ProfileEditScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  // `?section=gallery` (freshness banner / reminders deep-link) auto-expands
  // the Gallery card on mount.
  const { section } = useLocalSearchParams<{ section?: string }>();
  // Skill levels are checked against the live taxonomy before saving.
  const { index: skillIndex, levels: skillLevels } = useSkillTaxonomy();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  // Q2.11 (T-09): what the form looked like when it loaded, so Cancel can
  // tell "nothing to lose" from "about to throw away five minutes of
  // typing". A deep compare of the serialised form is cheap on a screen
  // this size and needs no per-field bookkeeping.
  const [pristine, setPristine] = useState<string | null>(null);
  // External credits live outside the PATCH payload — the editor mutates
  // them through its own endpoints (like the gallery does with /media).
  const [externalCredits, setExternalCredits] = useState<ExternalCreditView[]>([]);
  // Whether the server knows the talent profile phase (4 digitals, natural
  // photos); the gallery offers only what it can keep.
  const [profilePhase, setProfilePhase] = useState(false);
  // Whether the server knows the B3a lists: then the identity goes with
  // the gender key, and Non-binary is offered.
  const [newValueLists, setNewValueLists] = useState(false);
  // The voice sample (B3b), managed here since the profile has no edit
  // controls; `extras` is whether the server stores one at all.
  const [voice, setVoice] = useState<{ extras: boolean; sample: MediaAssetView | null }>({
    extras: false,
    sample: null,
  });
  const toast = useToast();
  const confirmSheet = useConfirmSheet();
  const scrollRef = useRef<ScrollViewInstance>(null);

  // Loaded once on mount; state is set only in the request's callbacks.
  useEffect(() => {
    let cancelled = false;
    getOwnTalentProfile()
      .then((profile) => {
        if (cancelled) return;
        const initial = fromProfile(profile);
        setForm(initial);
        setPristine(JSON.stringify(initial));
        setExternalCredits(profile.externalCredits);
        setProfilePhase(knowsProfilePhase(profile));
        setNewValueLists(knowsValueLists(profile));
        setVoice({ extras: knowsProfileExtras(profile), sample: profile.voiceSample ?? null });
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

  // After a voice sample upload or removal: read the sample again.
  const reloadVoice = () => {
    getOwnTalentProfile()
      .then((profile) => setVoice({ extras: knowsProfileExtras(profile), sample: profile.voiceSample ?? null }))
      .catch(() => undefined);
  };

  const isDirty = form !== null && pristine !== null && JSON.stringify(form) !== pristine;

  const onCancel = () => {
    if (!isDirty) {
      safeBack(router, '/(tabs)');
      return;
    }
    confirmSheet.show({
      title: t('profile.discard.title'),
      message: t('profile.discard.body'),
      actions: [
        {
          label: t('profile.discard.confirm'),
          variant: 'destructive',
          onPress: () => safeBack(router, '/(tabs)'),
        },
      ],
      cancelLabel: t('profile.discard.keepEditing'),
    });
  };

  const patch = useMemo(() => {
    if (!form) return null;
    const height = form.heightCm.trim() === '' ? undefined : Number.parseInt(form.heightCm, 10);
    const weight = form.weightKg.trim() === '' ? undefined : Number.parseInt(form.weightKg, 10);
    const raw = {
      displayName: form.displayName.trim(),
      bio: form.bio.trim() === '' ? undefined : form.bio.trim(),
      heightCm: Number.isFinite(height) ? height : undefined,
      openToTravel: form.openToTravel,
      // Legacy `skills` intentionally omitted — the server mirrors it from
      // skillsDetailed on every write. Levels are made valid for each
      // skill's current scale (an admin may have changed it) so the server
      // never rejects a level the talent cannot see. No level on a
      // BACKGROUND/LICENCE pick goes as null (round 4 set 3, §2.2).
      skillsDetailed: skillPicksForSave(form.skillsDetailed, skillIndex, skillLevels),
      dialects: form.dialects,
      ...(isEgyptGovernorate(form.governorate) ? { governorate: form.governorate } : {}),
      weightKg: Number.isFinite(weight) ? weight : undefined,
      languages: form.languages,
      // Only sent once chosen: an unknown gender must not be written blank.
      // The gender key carries MALE, FEMALE or OTHER; the identity goes too
      // where the server stores it.
      ...(form.gender
        ? { gender: genderOf(form.gender), ...(newValueLists ? { genderIdentity: form.gender } : {}) }
        : {}),
      // Full-array replace — clearing every row clears the icon row.
      socialLinks: toSocialLinks(form.socialRaw),
    };
    return UpdateTalentProfileInput.safeParse(raw);
  }, [form, newValueLists, skillIndex, skillLevels]);

  // Round 4 (F): what is wrong right now, under the field it is about —
  // checked when a field is left, all at once on Save (which stays
  // tappable): the local checks first, then the schema's issues.
  const fieldErrors = ((): FieldErrorMap<ProfileEditField> => {
    if (!form) return {};
    const out: FieldErrorMap<ProfileEditField> = {};
    if (patch && !patch.success) {
      Object.assign(
        out,
        issuesToFieldErrors(patch.error.issues, t, { fields: PROFILE_EDIT_FIELDS }).fields,
      );
    }
    if (form.displayName.trim().length < DISPLAY_NAME_MIN) {
      out.displayName = t('validation.displayName.tooShort', { min: DISPLAY_NAME_MIN });
    }
    if (heightOutOfRange(form.heightCm)) out.heightCm = t('wizard.errors.height');
    const badSocial = invalidSocialPlatforms(form.socialRaw);
    if (badSocial.length > 0) {
      out.socialLinks = t('profile.errors.socialInvalid', {
        platform: badSocial
          .map((platform) => t(`profile.social.platform.${platform}`, { defaultValue: platform }))
          .join(lang === 'ar' ? '، ' : ', '),
      });
    }
    return out;
  })();
  const formErrors = useFormErrors({
    order: PROFILE_EDIT_FIELDS,
    errors: fieldErrors,
    values: form
      ? {
          displayName: form.displayName,
          heightCm: form.heightCm,
          weightKg: form.weightKg,
          socialLinks: form.socialRaw,
        }
      : undefined,
    scrollRef,
  });

  const onSave = async () => {
    if (saving) return;
    if (!form) return;
    if (!formErrors.validate()) return;
    // A schema issue no field shows (rare: the checks above cover the
    // form) is said once at the top of the form.
    if (patch && !patch.success) {
      const { orphans } = issuesToFieldErrors(patch.error.issues, t, { fields: PROFILE_EDIT_FIELDS });
      formErrors.setMessage(orphanMessage(orphans));
      return;
    }
    if (!patch || !patch.success) return; // tsc narrowing
    setSaving(true);
    try {
      const saved = await updateTalentProfile(patch.data);
      // The server hides contact details in free text until a booking is
      // accepted; say so instead of a bare "Saved" (QA 2026-11-02).
      const changed = redactedFields(
        { bio: patch.data.bio, displayName: patch.data.displayName },
        { bio: saved.bio, displayName: saved.displayName },
      );
      if (changed.length > 0) {
        toast.showInfo(t('profile.redactedOnSave'));
      } else {
        toast.showSuccess(t('profile.saveSuccess', { defaultValue: 'Profile saved.' }));
      }
      safeBack(router, '/(tabs)');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await signOutToWelcome(router);
        return;
      }
      const mapped =
        err instanceof ApiError
          ? serverErrorToFormErrors(err, t, { fields: PROFILE_EDIT_FIELDS })
          : null;
      if (mapped) {
        formErrors.showServerErrors(mapped);
        return;
      }
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'profile.errors.save' }),
      );
    } finally {
      setSaving(false);
    }
  };

  // Modal grammar: Cancel leading, the verb trailing. The swipe-down is
  // blocked while there are unsaved edits so they can't be lost by accident.
  const cancelAction = { label: t('common.cancel'), onPress: onCancel };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <SheetHeader title={t('profile.editTitle')} leftAction={cancelAction} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.text.secondary} />
        </View>
      </View>
    );
  }

  if (loadError || !form) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <SheetHeader title={t('profile.editTitle')} leftAction={cancelAction} />
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[4] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="headline" align="center">
              {t('profile.errors.title')}
            </Text>
            <Text variant="callout" tone="secondary" align="center">
              {loadError}
            </Text>
            <Button label={t('common.back')} variant="secondary" size="md" onPress={() => safeBack(router, '/(tabs)')} />
          </Stack>
        </View>
      </View>
    );
  }

  const dialectSet: ReadonlySet<Dialect> = new Set(form.dialects);

  const identityError = Boolean(
    formErrors.errorFor('displayName') ||
      formErrors.errorFor('heightCm') ||
      formErrors.errorFor('weightKg'),
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      {/* Save stays tappable while not saving: onSave marks every blocking
          reason under its field instead of a silently dead verb. */}
      <SheetHeader
        title={t('profile.editTitle')}
        leftAction={cancelAction}
        rightAction={{
          label: t('profile.saveShort'),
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
          contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[4], paddingBottom: space[16] }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={4}>
            {/* Round 4 (F): a refusal tied to no field, under the Save it
                answers (this sheet's primary action is in its bar). */}
            <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
            {/* PHOTO — primary headshot. Tap to pick + upload. The hero of
                this screen: shown above the cards rather than inside them
                so the upload affordance is the first thing the user sees. */}
            <View style={{ alignItems: 'center', paddingVertical: space[3] }}>
              <AvatarPicker
                name={form.displayName || ' '}
                photoUrl={form.photoUrl}
                size={128}
                onUploaded={(asset) =>
                  setForm((p) => (p ? { ...p, photoUrl: asset.url } : p))
                }
                onError={(message) => toast.showError(message)}
              />
            </View>

            {/* One inset grouped list: each section is a row that opens in place. */}
            <ListGroup>
              {/* GALLERY — ordered photos + videos with cover/reorder/delete.
                  Self-contained: loads and mutates /media directly, so it
                  sits outside the PATCH form payload. */}
              <EditSection
                title={t('profile.editSections.gallery', { defaultValue: 'Gallery' })}
                summary={t('profile.editSections.gallerySummary', {
                  defaultValue: 'Photos and videos on your public profile',
                })}
                initiallyOpen={section === 'gallery'}
              >
                <GalleryManager
                  phase={profilePhase}
                  onCoverChanged={(url) =>
                    setForm((p) => (p ? { ...p, photoUrl: url } : p))
                  }
                />
              </EditSection>

              {/* IDENTITY — name, height, travel */}
              <EditSection
                title={t('profile.editSections.identity')}
                summary={[
                  form.displayName,
                  form.heightCm.trim() !== '' ? t('profile.heightCm', { value: form.heightCm }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                reveals={formErrors.reveals}
                errorInside={identityError}
              >
                <Stack gap={4}>
                  <Input
                    label={t('wizard.basics.displayName')}
                    value={form.displayName}
                    onChangeText={(v) => setForm((p) => (p ? { ...p, displayName: v } : p))}
                    ref={formErrors.inputRef('displayName')}
                    onBlur={() => formErrors.blur('displayName')}
                    error={formErrors.errorFor('displayName')}
                    placeholder={t('wizard.basics.displayNamePlaceholder')}
                    autoCapitalize="words"
                    returnKeyType="next"
                  />
                  <Input
                    label={t('wizard.craft.height')}
                    value={form.heightCm}
                    onChangeText={(v) =>
                      setForm((p) => (p ? { ...p, heightCm: numericInput(v) } : p))
                    }
                    placeholder={t('wizard.craft.heightPlaceholder')}
                    keyboardType="number-pad"
                    maxLength={3}
                    ref={formErrors.inputRef('heightCm')}
                    onBlur={() => formErrors.blur('heightCm')}
                    error={formErrors.errorFor('heightCm')}
                  />
                  <Input
                    label={t('wizard.basics2.weight')}
                    value={form.weightKg}
                    onChangeText={(v) =>
                      setForm((p) => (p ? { ...p, weightKg: numericInput(v) } : p))
                    }
                    keyboardType="number-pad"
                    maxLength={3}
                    ref={formErrors.inputRef('weightKg')}
                    onBlur={() => formErrors.blur('weightKg')}
                    error={formErrors.errorFor('weightKg')}
                  />
                  <Stack gap={2}>
                    <FieldLabel>{t('wizard.basics.gender')}</FieldLabel>
                    <View style={styles.chipWrap}>
                      {offeredValues('gender', newValueLists).map((g) => (
                        <Chip
                          key={g}
                          label={t(valueLabelKey('gender', g))}
                          selected={form.gender === g}
                          size="sm"
                          onPress={() => setForm((p) => (p ? { ...p, gender: g } : p))}
                        />
                      ))}
                    </View>
                  </Stack>
                  {/* Round 2 (decision 5): the searchable sheet, not 27 chips. */}
                  <LocationField
                    mode={LOCATION_PICK_MODES.GOVERNORATE}
                    label={t('wizard.location.governorate')}
                    value={toLocationValue(form.governorate, null)}
                    onChange={(picked) =>
                      setForm((p) => (p ? { ...p, governorate: picked.governorate } : p))
                    }
                  />
                  <Stack gap={2}>
                    <FieldLabel>{t('profile.stats.languages')}</FieldLabel>
                    <View style={styles.chipWrap}>
                      {TALENT_LANGUAGES.map((l) => {
                        const selected = form.languages.includes(l);
                        return (
                          <Chip
                            key={l}
                            label={languageLabel(l, lang)}
                            selected={selected}
                            size="sm"
                            onPress={() =>
                              setForm((p) =>
                                p
                                  ? {
                                      ...p,
                                      languages: selected
                                        ? p.languages.filter((x) => x !== l)
                                        : [...p.languages, l],
                                    }
                                  : p,
                              )
                            }
                          />
                        );
                      })}
                    </View>
                  </Stack>
                  <OptionRow
                    title={t('wizard.location.travel')}
                    selected={form.openToTravel}
                    onPress={() =>
                      setForm((p) => (p ? { ...p, openToTravel: !p.openToTravel } : p))
                    }
                  />
                </Stack>
              </EditSection>

              {/* BIO — plain multiline field inside the section group. */}
              <EditSection
                title={t('profile.editSections.bio')}
                summary={
                  form.bio.trim().length === 0
                    ? t('profile.editSections.bioEmpty')
                    : truncate(form.bio, 80)
                }
              >
                <Stack gap={2}>
                  <BioInput
                    value={form.bio}
                    onChange={(v) => setForm((p) => (p ? { ...p, bio: v.slice(0, TALENT_BIO_MAX) } : p))}
                  />
                  <Text variant="footnote" tone="tertiary" align="end" tabular>
                    {t('wizard.bio.counter', { current: form.bio.length, max: TALENT_BIO_MAX })}
                  </Text>
                </Stack>
              </EditSection>

              {/* CRAFT — structured skills and dialects. Work types have
                  their own screen (/profile-work-types). */}
              <EditSection
                title={t('profile.editSections.craft')}
                summary={t('profile.editSections.craftSummary', {
                  skills: form.skillsDetailed.length,
                })}
              >
                <Stack gap={5}>
                  <Stack gap={2}>
                    <FieldLabel>{t('wizard.craft.skillsLabel')}</FieldLabel>
                    {/* Phase 4: structured skills (SkillsAccordion, adult
                        mode) writing skillsDetailed. The accordion hosts its
                        own ScrollView + sticky count bar, so it gets a
                        bounded viewport inside this screen's scroll. */}
                    <View style={{ height: SKILLS_ACCORDION_HEIGHT }}>
                      <SkillsAccordion
                        mode="adult"
                        value={form.skillsDetailed}
                        onChange={(next) =>
                          setForm((p) => (p ? { ...p, skillsDetailed: next } : p))
                        }
                      />
                    </View>
                  </Stack>
                  <Stack gap={2}>
                    <FieldLabel>{t('wizard.craft.dialectsLabel')}</FieldLabel>
                    {/* Round 2 (decision 12): a grouped list — Egyptian,
                        Arabic, then Other. No cap on a talent's own list. */}
                    <DialectChecklist
                      labelFamily={DIALECT_LABEL_FAMILIES.TALENT}
                      appearance="plain"
                      selected={dialectSet}
                      onToggle={(d) =>
                        setForm((p) => (p ? { ...p, dialects: [...toggleDialect(p.dialects, d)] } : p))
                      }
                    />
                  </Stack>
                </Stack>
              </EditSection>

              {/* SOCIAL LINKS — @handles / URLs, saved with the profile PATCH. */}
              <EditSection
                title={t('profile.editSections.social', { defaultValue: 'Social links' })}
                summary={
                  Object.values(form.socialRaw).filter((v) => v.trim().length > 0).length === 0
                    ? t('profile.editSections.socialEmpty', {
                        defaultValue: 'Link Instagram, TikTok, YouTube…',
                      })
                    : t('profile.editSections.socialCount', {
                        defaultValue: '{{count}} linked',
                        count: Object.values(form.socialRaw).filter((v) => v.trim().length > 0)
                          .length,
                      })
                }
                reveals={formErrors.reveals}
                errorInside={Boolean(formErrors.errorFor('socialLinks'))}
              >
                <View ref={formErrors.fieldRef('socialLinks')} collapsable={false} style={{ gap: space[2] }}>
                  <SocialLinksEditor
                    value={form.socialRaw}
                    onChange={(next) => setForm((p) => (p ? { ...p, socialRaw: next } : p))}
                  />
                  {formErrors.errorFor('socialLinks') ? (
                    <FieldError message={formErrors.errorFor('socialLinks') as string} />
                  ) : null}
                </View>
              </EditSection>

              {/* EXTERNAL WORK — self-added credits, saved through their own
                  endpoints (outside the PATCH form payload, like the gallery). */}
              <EditSection
                title={t('profile.external.title')}
                summary={
                  externalCredits.length === 0
                    ? t('profile.external.subEdit')
                    : t('profile.external.count', { count: externalCredits.length })
                }
              >
                <ExternalCreditsEditor
                  credits={externalCredits}
                  onChanged={setExternalCredits}
                />
              </EditSection>

              {/* VOICE SAMPLE — uploaded and removed through /media, like the gallery. */}
              {voice.extras ? (
                <EditSection
                  title={t('profile.sections.voiceSample')}
                  summary={voice.sample ? t('profile.voiceSample.summarySet') : t('profile.voiceSample.summaryNone')}
                >
                  <VoiceSampleCard asset={voice.sample} canManage onChanged={reloadVoice} />
                </EditSection>
              ) : null}
            </ListGroup>

            {/* The rest of the profile: each has its own editor. The profile
                page itself has no edit links (it reads like a producer sees it). */}
            <ListGroup header={t('profile.editMore.title')}>
              {PROFILE_DETAIL_EDITORS.filter((editor) => profilePhase || !editor.phase).map((editor) => (
                <ListRow
                  key={editor.key}
                  title={t(editor.titleKey)}
                  onPress={() => router.push(editor.route as never)}
                />
              ))}
            </ListGroup>

          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

function BioInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
  const direction = useLayoutDirection();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={t('wizard.bio.placeholder')}
      placeholderTextColor={theme.text.tertiary}
      multiline
      textAlignVertical="top"
      style={{
        minHeight: 120,
        borderWidth: 1,
        borderColor: theme.borderControl,
        borderRadius: radius.md,
        padding: space[3],
        color: theme.text.primary,
        fontFamily: fontFamilyFor(i18n.language === 'en' ? 'en' : 'ar'),
        fontSize: typography.scale.callout.size,
        lineHeight: typography.scale.callout.lineHeight,
        textAlign: inputTextAlign(direction),
      }}
    />
  );
}

function truncate(value: string, max: number): string {
  const trimmed = value.trim();
  if (trimmed.length <= max) return trimmed;
  return trimmed.slice(0, max - 1).trimEnd() + '…';
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});

// Its confirm sheet is hosted inside the modal (see withScreenConfirmSheet).
export default withTalentRoute(withScreenConfirmSheet(ProfileEditScreen));
