import { Redirect, useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  StyleSheet,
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
  OptionRow,
  Stack,
  Text,
  withScreenConfirmSheet,
  useToast,
} from '@/src/design/components';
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
import { knowsProfilePhase } from '@/src/lib/profile-view-model';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { useSkillTaxonomy } from '@/src/store/skill-taxonomy';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import { knowsValueLists, offeredValues, valueLabelKey } from '@/src/lib/value-lists';
import {
  offeredDetailEditors,
  PROFILE_EDIT_SECTIONS,
  PROFILE_GALLERY_ROUTE,
  PROFILE_SKILLS_ROUTE,
  profileEditSectionOf,
  type ProfileEditSection,
} from '@/src/lib/profile-edit-routes';
import { knowsDesignFields } from '@/src/lib/design-fields';
import { SettingsPage, SettingsPageState } from '@/src/screens/settings/SettingsPage';
import { EditSection, FieldLabel } from '@/src/screens/profile-edit/EditSection';
import { ExternalCreditsEditor } from '@/src/screens/profile-edit/ExternalCreditsEditor';
import { skillsDraft, useSkillsDraft } from '@/src/store/skills-draft';
import {
  SocialLinksEditor,
  invalidSocialPlatforms,
} from '@/src/screens/profile-edit/SocialLinksEditor';
import type { ExternalCreditView, TalentPublicView } from '@/src/shared/dto/talent';
import { UpdateTalentProfileInput } from '@/src/shared/dto/talent';
import { TALENT_BIO_MAX } from '@/src/shared/constants/talent';
import { type Dialect } from '@/src/shared/enums';
import { toggleDialect } from '@/src/lib/dialect-sections';
import {
  DIALECT_LABEL_FAMILIES,
  DialectChecklist,
} from '@/src/screens/dialects/DialectChecklist';
import {
  languageLabel,
  TALENT_LANGUAGES,
} from '@/src/shared/taxonomy/languages';
import { LOCATION_PICK_MODES, toLocationValue } from '@/src/lib/location-search';
import { LocationField } from '@/src/screens/location/LocationField';
import { redactedFields } from '@/src/lib/redaction-notice';
import { signOutToWelcome } from '@/src/lib/sign-out';
import {
  blockedClears,
  changedFields,
  profileEditFormOf,
  profileEditPatch,
  refreshUntouched,
  sameField,
  type ProfileEditForm,
} from '@/src/lib/profile-edit-form';
import { useDiscardGuard } from '@/src/design/use-discard-guard';


const HEIGHT_MIN = 100;
const HEIGHT_MAX = 230;

type FormState = ProfileEditForm;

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

/** The photos and videos on the profile (not the voice sample). */
function mediaCountOf(profile: TalentPublicView): number {
  return profile.media.filter((m) => m.kind !== 'AUDIO').length;
}

function ProfileEditScreen({ section }: { readonly section: ProfileEditSection | null }) {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const router = useRouter();
  // Skill levels are checked against the live taxonomy before saving.
  const { index: skillIndex, levels: skillLevels } = useSkillTaxonomy();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  // The form as typed; its skills come from the skills draft while this
  // screen is open (the Skills page edits the draft).
  const [baseForm, setForm] = useState<FormState | null>(null);
  const draftSkills = useSkillsDraft();
  const form = useMemo(
    () =>
      baseForm && draftSkills ? { ...baseForm, skillsDetailed: [...draftSkills] } : baseForm,
    [baseForm, draftSkills],
  );
  // The profile as last read: Save sends only what differs from it, and
  // leaving with a difference asks first (src/lib/profile-edit-form.ts).
  const [baseline, setBaseline] = useState<FormState | null>(null);
  // External credits live outside the PATCH payload — the editor mutates
  // them through its own endpoints (like the gallery does with /media).
  const [externalCredits, setExternalCredits] = useState<ExternalCreditView[]>([]);
  // Whether the server knows the talent profile phase (4 digitals, natural
  // photos); the gallery offers only what it can keep.
  const [profilePhase, setProfilePhase] = useState(false);
  // Whether the server knows the B3a lists: then the identity goes with
  // the gender key, and Non-binary is offered.
  const [newValueLists, setNewValueLists] = useState(false);
  // Whether the server knows the design profile fields (B9): only then are
  // their editors listed.
  const [designFields, setDesignFields] = useState(false);
  // How many photos and videos the profile has (the Manage media row).
  const [mediaCount, setMediaCount] = useState(0);
  const toast = useToast();
  const scrollRef = useRef<ScrollViewInstance>(null);

  // Loaded once on mount; state is set only in the request's callbacks.
  useEffect(() => {
    let cancelled = false;
    getOwnTalentProfile()
      .then((profile) => {
        if (cancelled) return;
        const initial = profileEditFormOf(profile);
        setForm(initial);
        setBaseline(initial);
        skillsDraft.start(initial.skillsDetailed);
        setMediaCount(mediaCountOf(profile));
        setExternalCredits(profile.externalCredits);
        setProfilePhase(knowsProfilePhase(profile));
        setNewValueLists(knowsValueLists(profile));
        setDesignFields(knowsDesignFields(profile));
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

  // The skills draft lives as long as this screen: saved or thrown away
  // with it.
  useEffect(() => () => skillsDraft.clear(), []);

  // `?section=skills` (a "Add your skills" reminder): once the form and its
  // skills draft are ready, the Skills page opens over it, once. Done there
  // comes back here, where Save sends the picks.
  const loaded = baseForm !== null;
  const openedSection = useRef(false);
  useEffect(() => {
    if (!loaded || openedSection.current || section !== PROFILE_EDIT_SECTIONS.skills) return;
    openedSection.current = true;
    router.push(PROFILE_SKILLS_ROUTE as never);
  }, [loaded, section, router]);

  // Back on this screen (Manage media, the Skills page, another editor):
  // the profile is read again. The cover and the media count follow it, and
  // so does every field not touched here, so Save never writes an old value
  // over one saved elsewhere meanwhile. Read through a ref: the reply lands
  // after the focus, against the form as it is then.
  const latest = useRef({ baseline, form });
  useEffect(() => {
    latest.current = { baseline, form };
  });
  const focusedOnce = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (!focusedOnce.current) {
        focusedOnce.current = true;
        return;
      }
      getOwnTalentProfile()
        .then((profile) => {
          setMediaCount(mediaCountOf(profile));
          const { baseline: base, form: current } = latest.current;
          if (!base || !current) return;
          const fresh = profileEditFormOf(profile);
          const next = refreshUntouched(base, current, fresh);
          if (sameField('skillsDetailed', base, current)) skillsDraft.set(fresh.skillsDetailed);
          setBaseline(next.baseline);
          setForm(next.form);
        })
        .catch(() => undefined);
    }, []),
  );

  const isDirty = form !== null && baseline !== null && changedFields(baseline, form).length > 0;

  // Back, the edge swipe and Android's back all ask the same question when
  // something is unsaved (useDiscardGuard); held while a save is in flight.
  const { allowLeave } = useDiscardGuard({
    dirty: isDirty,
    busy: saving,
    enabled: !loading && !loadError && form !== null,
  });
  const onCancel = () => safeBack(router, '/(tabs)');

  // Emptied height or weight the server cannot clear yet (BACKEND
  // DEPENDENCY, SERVER_CLEARS_BODY_STATS): said under the field.
  const blocked = form && baseline ? blockedClears(baseline, form) : [];

  // Only the fields changed here; a cleared bio goes as null.
  const patch = useMemo(() => {
    if (!form || !baseline) return null;
    const raw = profileEditPatch(baseline, form, { skillIndex, skillLevels, newValueLists });
    return UpdateTalentProfileInput.safeParse(raw);
  }, [baseline, form, newValueLists, skillIndex, skillLevels]);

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
    if (blocked.includes('heightCm')) out.heightCm = t('profile.errors.heightCannotClear');
    if (blocked.includes('weightKg')) out.weightKg = t('profile.errors.weightCannotClear');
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
    // Nothing changed here: leave without claiming a save.
    if (Object.keys(patch.data).length === 0) {
      allowLeave();
      safeBack(router, '/(tabs)');
      return;
    }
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
      // Saved: leaving is not a discard.
      allowLeave();
      safeBack(router, '/(tabs)');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        allowLeave();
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

  // The design's pushed page: the round Back (asks before throwing edits
  // away), the sections, then the one gold Save under them.
  if (loading || loadError || !form) {
    return (
      <SettingsPage
        title={t('profile.editTitle')}
        onBack={onCancel}
        state={
          <SettingsPageState
            title={loading ? undefined : t('profile.errors.title')}
            message={loading ? null : (loadError ?? '')}
          />
        }
      />
    );
  }

  const dialectSet: ReadonlySet<Dialect> = new Set(form.dialects);

  const identityError = Boolean(
    formErrors.errorFor('displayName') ||
      formErrors.errorFor('heightCm') ||
      formErrors.errorFor('weightKg'),
  );

  return (
    <SettingsPage title={t('profile.editTitle')} onBack={onCancel} scrollRef={scrollRef}>
      <Stack gap={4}>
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
          {/* MEDIA — photos, digitals, videos and the voice sample on their
              own page (Manage media), saved through /media as they change. */}
          <ListRow
            title={t('profile.media.title')}
            subtitle={t('profile.media.rowSummary', { n: mediaCount })}
            onPress={() => router.push(PROFILE_GALLERY_ROUTE as never)}
          />

          {/* IDENTITY — name, height, travel */}
          <EditSection
            title={t('profile.editSections.identity')}
            initiallyOpen={section === PROFILE_EDIT_SECTIONS.identity}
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

          {/* SKILLS — their own page (search, picks, groups); the picks
              come back through the skills draft and save with this form. */}
          <ListRow
            title={t('wizard.craft.skillsLabel')}
            value={String(form.skillsDetailed.length)}
            accessibilityLabel={`${t('wizard.craft.skillsLabel')}, ${t('funnel.skills.count', {
              count: form.skillsDetailed.length,
            })}`}
            onPress={() => router.push(PROFILE_SKILLS_ROUTE as never)}
          />

          {/* DIALECTS — round 2 (decision 12): a grouped list, Egyptian,
              Arabic, then Other. No cap on a talent's own list. Work types
              have their own screen (/profile-work-types). */}
          <EditSection
            title={t('wizard.craft.dialectsLabel')}
            summary={t('profile.editSections.dialectsSummary', { n: form.dialects.length })}
          >
            <DialectChecklist
              labelFamily={DIALECT_LABEL_FAMILIES.TALENT}
              appearance="plain"
              selected={dialectSet}
              onToggle={(d) =>
                setForm((p) => (p ? { ...p, dialects: [...toggleDialect(p.dialects, d)] } : p))
              }
            />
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
              designFields={designFields}
            />
          </EditSection>

        </ListGroup>
      </Stack>

      {/* Save stays tappable while not saving: onSave marks every blocking
          reason under its field instead of a silently dead verb. A refusal
          tied to no field shows right under the Save it answers. */}
      <Stack gap={3}>
        <Button
          label={t('profile.saveShort')}
          variant="primary"
          size="lg"
          fullWidth
          loading={saving}
          disabled={saving}
          onPress={() => void onSave()}
        />
        <FormMessage ref={formErrors.messageRef()} message={formErrors.message} />
      </Stack>

      {/* The rest of the profile: each has its own editor. The profile
          page itself has no edit links (it reads like a producer sees it). */}
      <ListGroup header={t('profile.editMore.title')}>
        {offeredDetailEditors({ phase: profilePhase, designFields }).map((editor) => (
          <ListRow
            key={editor.key}
            title={t(editor.titleKey)}
            onPress={() => router.push(editor.route as never)}
          />
        ))}
      </ListGroup>
    </SettingsPage>
  );
}

/** The box stays 120 tall: 96 of text plus the field's 12 above and below. */
const BIO_INPUT_MIN_HEIGHT = 96;

function BioInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useTranslation();
  // The shared field, multiline: its border, focus ring, Arabic line height
  // and top-aligned text (DESIGN.md, Keyboard and fields).
  return (
    <Input
      value={value}
      onChangeText={onChange}
      placeholder={t('wizard.bio.placeholder')}
      multiline
      textAlignVertical="top"
      style={{ minHeight: BIO_INPUT_MIN_HEIGHT }}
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

const ProfileEditPage = withScreenConfirmSheet(ProfileEditScreen);

/**
 * `?section=gallery` (the old freshness banner and reminder links) opened
 * the gallery inside this form; it now has its own page, Manage media.
 * `?section=skills` and `?section=identity` (the profile reminders) land on
 * that part of the form (PROFILE_EDIT_SECTIONS).
 */
function ProfileEditRoute() {
  const { section } = useLocalSearchParams<{ section?: string }>();
  if (section === 'gallery') return <Redirect href={PROFILE_GALLERY_ROUTE as never} />;
  return <ProfileEditPage section={profileEditSectionOf(section)} />;
}

// It hosts its own confirm sheet (withScreenConfirmSheet), as when it was a modal.
export default withTalentRoute(ProfileEditRoute);
