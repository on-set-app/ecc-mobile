import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  AvatarPicker,
  Button,
  Chip,
  Input,
  OptionRow,
  Stack,
  Surface,
  Text,
  useConfirmSheet,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { cairoFontByWeight, space, typography } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { apiErrorCopy } from '@/src/lib/api-error-copy';
import { withTalentRoute } from '@/src/lib/route-guard';
import { safeBack } from '@/src/lib/safe-back';
import { normalizeSocialInput, socialUrlToHandle } from '@/src/lib/social-links';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import { SkillsAccordion } from '@/src/screens/funnel/SkillsAccordion';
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
import { TALENT_BIO_MAX, TALENT_CATEGORIES_MAX } from '@/src/shared/constants/talent';
import { SocialPlatformValues } from '@/src/shared/enums';
import {
  DialectValues,
  TalentCategoryValues,
  type Dialect,
  type TalentCategory,
} from '@/src/shared/enums';
import { GenderValues, type Gender } from '@/src/shared/enums';
import { EgyptGovernorates } from '@/src/shared/taxonomy/egypt';
import {
  canonicalLanguage,
  languageLabel,
  TALENT_LANGUAGES,
} from '@/src/shared/taxonomy/languages';
import { governorateLabel, isEgyptGovernorate } from '@/src/lib/location-labels';
import { redactedFields } from '@/src/lib/redaction-notice';
import { clearSession } from '@/src/store/session';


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
  categories: TalentCategory[];
  /** Structured picks [{skill, level?}] — replaces the legacy free-text
   * skills chips (Phase 4). The server mirrors bare values into `skills`,
   * so the PATCH sends skillsDetailed ONLY. */
  skillsDetailed: SkillPick[];
  dialects: Dialect[];
  // QA 2026-11-02: set in onboarding and then never editable again.
  governorate: string;
  weightKg: string;
  languages: string[];
  /** Null until known — the own-profile read may not carry it yet. */
  gender: Gender | null;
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
    categories: [...p.categories],
    skillsDetailed: [...p.skillsDetailed],
    dialects: [...p.dialects],
    governorate: p.governorate,
    weightKg: p.weightKg !== null ? String(p.weightKg) : '',
    // Older rows carry codes ('ar') or odd casing; edit the canonical names.
    languages: [
      ...new Set(p.languages.map((l) => canonicalLanguage(l) ?? l)),
    ],
    gender: p.gender ?? null,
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

function ProfileEditScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();
  // `?section=gallery` (freshness banner / reminders deep-link) auto-expands
  // the Gallery card on mount.
  const { section } = useLocalSearchParams<{ section?: string }>();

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
  const toast = useToast();
  const confirmSheet = useConfirmSheet();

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
      categories: form.categories,
      // Legacy `skills` intentionally omitted — the server mirrors it from
      // skillsDetailed on every write.
      skillsDetailed: form.skillsDetailed,
      dialects: form.dialects,
      ...(isEgyptGovernorate(form.governorate) ? { governorate: form.governorate } : {}),
      weightKg: Number.isFinite(weight) ? weight : undefined,
      languages: form.languages,
      // Only sent once chosen: an unknown gender must not be written blank.
      ...(form.gender ? { gender: form.gender } : {}),
      // Full-array replace — clearing every row clears the icon row.
      socialLinks: toSocialLinks(form.socialRaw),
    };
    return UpdateTalentProfileInput.safeParse(raw);
  }, [form]);

  const onSave = async () => {
    if (saving) return;
    // Gather every blocking reason at once: local-form checks (displayName,
    // categories, height range) PLUS schema-level Zod issues. If the user
    // tapped a "disabled" button intentionally, they get the full list of
    // why instead of silence. The button is no longer pre-disabled — only
    // disabled while submitting.
    if (!form) return;
    const reasons: string[] = [];
    if (form.displayName.trim().length < 2) {
      reasons.push(t('validation.displayName.tooShort', { min: 2 }));
    }
    if (form.categories.length < 1) {
      reasons.push(t('profile.errors.categoriesRequired'));
    }
    if (heightInvalid) {
      reasons.push(
        t('profile.errors.heightRange', { min: HEIGHT_MIN, max: HEIGHT_MAX }),
      );
    }
    for (const platform of invalidSocialPlatforms(form.socialRaw)) {
      reasons.push(
        t('profile.errors.socialInvalid', {
          defaultValue: '{{platform}}: enter a handle or a valid link.',
          platform: t(`profile.social.platform.${platform}`, { defaultValue: platform }),
        }),
      );
    }
    if (patch && !patch.success) {
      reasons.push(...formatZodIssues(patch.error.issues, t));
    }
    if (reasons.length > 0) {
      toast.showErrors(reasons);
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
        await clearSession();
        router.replace('/welcome');
        return;
      }
      toast.showServerError(
        apiErrorCopy(err, t, { fallbackKey: 'profile.errors.save' }),
      );
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = (c: TalentCategory) => {
    setForm((prev) => {
      if (!prev) return prev;
      const selected = prev.categories.includes(c);
      if (selected) return { ...prev, categories: prev.categories.filter((x) => x !== c) };
      if (prev.categories.length >= TALENT_CATEGORIES_MAX) return prev;
      return { ...prev, categories: [...prev.categories, c] };
    });
  };

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </View>
    );
  }

  if (loadError || !form) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {t('profile.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {loadError}
            </Text>
            <Button label={t('common.back')} variant="secondary" size="md" onPress={() => safeBack(router, '/(tabs)')} />
          </Stack>
        </View>
      </View>
    );
  }

  const heightInvalid =
    form.heightCm.trim() !== '' &&
    (!Number.isFinite(Number.parseInt(form.heightCm, 10)) ||
      Number.parseInt(form.heightCm, 10) < HEIGHT_MIN ||
      Number.parseInt(form.heightCm, 10) > HEIGHT_MAX);

  const canSave =
    patch?.success === true &&
    form.displayName.trim().length >= 2 &&
    form.categories.length >= 1 &&
    !heightInvalid &&
    !saving;

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <SafeAreaView style={{ flex: 1 }}>
      {/* Compact top bar — Cancel left, title center, save handled by sticky CTA below. */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: space[5],
          paddingTop: space[2],
          paddingBottom: space[3],
        }}
      >
        {/* Cancel (not back) — discards unsaved edits, so the visible label
            and the a11y label both say Cancel. T-09: it used to discard them
            without asking. */}
        <Pressable
          onPress={onCancel}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={t('common.cancel')}
        >
          <Text variant="label" tone="secondary">
            {t('common.cancel')}
          </Text>
        </Pressable>
        <Text variant="label" tone="primary" weight="600">
          {t('profile.editTitle')}
        </Text>
        <View style={{ width: 48 }} />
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
              <View style={{ height: space[3] }} />
              <Text variant="caption" tone="tertiary" align="center">
                {t(form.photoUrl ? 'profile.editSections.photoChange' : 'profile.editSections.photoAdd')}
              </Text>
            </View>

            {/* GALLERY — ordered photos + videos with cover/reorder/delete.
                Self-contained: loads and mutates /media directly, so it
                sits outside the PATCH form payload. */}
            <ExpandableCard
              title={t('profile.editSections.gallery', { defaultValue: 'Gallery' })}
              summary={t('profile.editSections.gallerySummary', {
                defaultValue: 'Photos and videos on your public profile',
              })}
              initiallyOpen={section === 'gallery'}
            >
              <GalleryManager
                onCoverChanged={(url) =>
                  setForm((p) => (p ? { ...p, photoUrl: url } : p))
                }
              />
            </ExpandableCard>

            {/* IDENTITY — name, height, travel */}
            <ExpandableCard
              title={t('profile.editSections.identity')}
              summary={[
                form.displayName,
                form.heightCm.trim() !== '' ? t('profile.heightCm', { value: form.heightCm }) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              <Stack gap={4}>
                <Input
                  label={t('wizard.basics.displayName')}
                  value={form.displayName}
                  onChangeText={(v) => setForm((p) => (p ? { ...p, displayName: v } : p))}
                  placeholder={t('wizard.basics.displayNamePlaceholder')}
                  autoCapitalize="words"
                  returnKeyType="next"
                />
                <Input
                  label={t('wizard.craft.height')}
                  value={form.heightCm}
                  onChangeText={(v) =>
                    setForm((p) => (p ? { ...p, heightCm: v.replace(/[^0-9]/g, '') } : p))
                  }
                  placeholder={t('wizard.craft.heightPlaceholder')}
                  keyboardType="number-pad"
                  maxLength={3}
                  error={heightInvalid ? t('wizard.errors.height') : undefined}
                />
                <Input
                  label={t('wizard.basics2.weight')}
                  value={form.weightKg}
                  onChangeText={(v) =>
                    setForm((p) => (p ? { ...p, weightKg: v.replace(/[^0-9]/g, '') } : p))
                  }
                  keyboardType="number-pad"
                  maxLength={3}
                />
                <Stack gap={2}>
                  <Text variant="label" tone="secondary">
                    {t('wizard.basics.gender')}
                  </Text>
                  <View style={styles.chipWrap}>
                    {GenderValues.map((g) => (
                      <Chip
                        key={g}
                        label={t(`wizard.basics.genderOptions.${g}`)}
                        selected={form.gender === g}
                        size="sm"
                        onPress={() => setForm((p) => (p ? { ...p, gender: g } : p))}
                      />
                    ))}
                  </View>
                </Stack>
                <Stack gap={2}>
                  <Text variant="label" tone="secondary">
                    {t('wizard.location.governorate')}
                  </Text>
                  <View style={styles.chipWrap}>
                    {EgyptGovernorates.map((g) => (
                      <Chip
                        key={g}
                        label={governorateLabel(g, lang)}
                        selected={form.governorate === g}
                        size="sm"
                        onPress={() => setForm((p) => (p ? { ...p, governorate: g } : p))}
                      />
                    ))}
                  </View>
                </Stack>
                <Stack gap={2}>
                  <Text variant="label" tone="secondary">
                    {t('profile.stats.languages')}
                  </Text>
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
            </ExpandableCard>

            {/* BIO — quoted block in a single Surface, no inline borrowed border. */}
            <ExpandableCard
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
                <Text variant="caption" tone="tertiary" align="right">
                  {t('wizard.bio.counter', { current: form.bio.length, max: TALENT_BIO_MAX })}
                </Text>
              </Stack>
            </ExpandableCard>

            {/* CRAFT — categories + structured skills */}
            <ExpandableCard
              title={t('profile.editSections.craft')}
              summary={t('profile.editSections.craftSummary', {
                cats: form.categories.length,
                skills: form.skillsDetailed.length,
              })}
            >
              <Stack gap={5}>
                <Stack gap={2}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text variant="label" tone="secondary">
                      {t('wizard.craft.categoriesLabel')}
                    </Text>
                    <Text variant="caption" tone="tertiary">
                      {t('wizard.categories.limit', { max: TALENT_CATEGORIES_MAX })}
                    </Text>
                  </View>
                  <View style={styles.chipWrap}>
                    {TalentCategoryValues.map((c) => (
                      <Chip
                        key={c}
                        label={t(`wizard.categories.options.${c}`)}
                        selected={form.categories.includes(c)}
                        size="sm"
                        onPress={() => toggleCategory(c)}
                      />
                    ))}
                  </View>
                </Stack>
                <Stack gap={2}>
                  <Text variant="label" tone="secondary">
                    {t('wizard.craft.skillsLabel')}
                  </Text>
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
                  <Text variant="label" tone="secondary">
                    {t('wizard.craft.dialectsLabel')}
                  </Text>
                  <View style={styles.chipWrap}>
                    {DialectValues.map((d) => {
                      const selected = form.dialects.includes(d);
                      return (
                        <Chip
                          key={d}
                          label={t(`wizard.skills.dialects.${d}`)}
                          selected={selected}
                          size="sm"
                          onPress={() => {
                            setForm((p) =>
                              p
                                ? {
                                    ...p,
                                    dialects: selected
                                      ? p.dialects.filter((x) => x !== d)
                                      : [...p.dialects, d],
                                  }
                                : p,
                            );
                          }}
                        />
                      );
                    })}
                  </View>
                </Stack>
              </Stack>
            </ExpandableCard>

            {/* SOCIAL LINKS — @handles / URLs, saved with the profile PATCH. */}
            <ExpandableCard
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
            >
              <SocialLinksEditor
                value={form.socialRaw}
                onChange={(next) => setForm((p) => (p ? { ...p, socialRaw: next } : p))}
              />
            </ExpandableCard>

            {/* EXTERNAL WORK — self-added credits, saved through their own
                endpoints (outside the PATCH form payload, like the gallery). */}
            <ExpandableCard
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
            </ExpandableCard>

            <Button
              label={t('profile.save')}
              variant="primary"
              size="lg"
              fullWidth
              loading={saving}
              // Always tappable while not actively saving — the onSave handler
              // surfaces every blocking reason via toast. A pre-disabled button
              // gives the user nothing to act on; this gives them a clear list.
              disabled={saving}
              onPress={onSave}
            />
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

// =============================================================================
// ExpandableCard — title + one-line summary collapsed; on tap, expands to
// reveal the editable fields. Independent open/close per card.
// =============================================================================
function ExpandableCard({
  title,
  summary,
  children,
  initiallyOpen = false,
}: {
  title: string;
  summary: string;
  children: React.ReactNode;
  /** Mount expanded (deep-links like `?section=gallery`). */
  initiallyOpen?: boolean;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  // Surface uses variant="outlined" — flat ON-SET card inside the form's
  // ScrollView.
  return (
    <Surface padding={4} radiusKey="lg" variant="outlined">
      <Pressable onPress={() => setOpen((s) => !s)} hitSlop={4}>
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: space[3],
          }}
        >
          <View style={{ flex: 1 }}>
            <Text variant="label" tone="tertiary" weight="600" style={{ letterSpacing: 0.6 }}>
              {title.toUpperCase()}
            </Text>
            <View style={{ height: 4 }} />
            <Text variant="body" tone="primary" numberOfLines={open ? undefined : 1}>
              {summary || ' '}
            </Text>
          </View>
          <Text variant="h2" tone="accent" weight="700" style={{ color: theme.accent }}>
            {open ? '−' : '+'}
          </Text>
        </View>
      </Pressable>
      {open ? (
        <View style={{ marginTop: space[4], gap: space[4] }}>{children}</View>
      ) : null}
    </Surface>
  );
}

function BioInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme(i18n.language === 'en' ? 'en' : 'ar');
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
        color: theme.text.primary,
        fontFamily: cairoFontByWeight['400'],
        fontSize: typography.scale.body.size,
        lineHeight: typography.scale.body.lineHeight,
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

export default withTalentRoute(ProfileEditScreen);
