import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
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

import {
  AvatarPicker,
  Button,
  Chip,
  GlassBackdrop,
  Input,
  OptionRow,
  Stack,
  Surface,
  Text,
  VoiceSamplePlayer,
  VoiceSampleRecorder,
  useToast,
} from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { cairoFontByWeight, space, typography } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { normalizeSocialInput, socialUrlToHandle } from '@/src/lib/social-links';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import { formatZodIssues } from '@/src/lib/zod-i18n';
import { GalleryManager } from '@/src/screens/profile-edit/GalleryManager';
import {
  SocialLinksEditor,
  emptySocialRaw,
  invalidSocialPlatforms,
  type SocialRawMap,
} from '@/src/screens/profile-edit/SocialLinksEditor';
import type { SocialLink, TalentPublicView, VoiceSample } from '@/src/shared/dto/talent';
import { UpdateTalentProfileInput } from '@/src/shared/dto/talent';
import { SocialPlatformValues } from '@/src/shared/enums';
import {
  DialectValues,
  TalentCategoryValues,
  type Dialect,
  type TalentCategory,
} from '@/src/shared/enums';
import { TalentSkillVocabulary } from '@/src/shared/taxonomy/egypt';
import { clearSession } from '@/src/store/session';

const CATEGORIES_MAX = 4;
const BIO_MAX = 500;
const SKILLS_MAX = 30;
const HEIGHT_MIN = 100;
const HEIGHT_MAX = 230;

interface FormState {
  displayName: string;
  bio: string;
  heightCm: string;
  openToTravel: boolean;
  categories: TalentCategory[];
  skills: string[];
  dialects: Dialect[];
  /** Tracked locally so AvatarPicker reflects newly uploaded photos
   * before the next /talents/me fetch lands. */
  photoUrl: string | null;
  /** Local mirror of voice samples; updated as new recordings finish
   * uploading. Persists between modal opens via the next focus refetch. */
  voiceSamples: VoiceSample[];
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
    skills: [...p.skills],
    dialects: [...p.dialects],
    photoUrl: p.primaryPhotoUrl,
    voiceSamples: [...p.voiceSamples],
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

export default function ProfileEditScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const toast = useToast();

  const load = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      setForm(fromProfile(profile));
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/role-splash');
        return;
      }
      setLoadError(err instanceof ApiError ? err.message : t('profile.errors.load'));
    } finally {
      setLoading(false);
    }
  }, [router, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const patch = useMemo(() => {
    if (!form) return null;
    const height = form.heightCm.trim() === '' ? undefined : Number.parseInt(form.heightCm, 10);
    const raw = {
      displayName: form.displayName.trim(),
      bio: form.bio.trim() === '' ? undefined : form.bio.trim(),
      heightCm: Number.isFinite(height) ? height : undefined,
      openToTravel: form.openToTravel,
      categories: form.categories,
      skills: form.skills,
      dialects: form.dialects,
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
      await updateTalentProfile(patch.data);
      router.back();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/role-splash');
        return;
      }
      toast.showServerError(
        err instanceof ApiError ? err.message : t('profile.errors.save'),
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
      if (prev.categories.length >= CATEGORIES_MAX) return prev;
      return { ...prev, categories: [...prev.categories, c] };
    });
  };

  const toggleSkill = (s: string) => {
    setForm((prev) => {
      if (!prev) return prev;
      const selected = prev.skills.includes(s);
      if (selected) return { ...prev, skills: prev.skills.filter((x) => x !== s) };
      if (prev.skills.length >= SKILLS_MAX) return prev;
      return { ...prev, skills: [...prev.skills, s] };
    });
  };

  if (loading) {
    return (
      <GlassBackdrop intensity="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={theme.accent} />
        </View>
      </GlassBackdrop>
    );
  }

  if (loadError || !form) {
    return (
      <GlassBackdrop intensity="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[5] }}>
          <Stack gap={4} style={{ alignItems: 'center' }}>
            <Text variant="h3" tone="primary" align="center">
              {t('profile.errors.title')}
            </Text>
            <Text variant="body" tone="secondary" align="center">
              {loadError}
            </Text>
            <Button label={t('common.back')} variant="secondary" size="md" onPress={() => router.back()} />
          </Stack>
        </View>
      </GlassBackdrop>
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
    <GlassBackdrop>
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
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button" accessibilityLabel={t("common.back")}>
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
                  onChange={(v) => setForm((p) => (p ? { ...p, bio: v.slice(0, BIO_MAX) } : p))}
                />
                <Text variant="caption" tone="tertiary" align="right">
                  {t('wizard.bio.counter', { current: form.bio.length, max: BIO_MAX })}
                </Text>
              </Stack>
            </ExpandableCard>

            {/* CRAFT — categories + skills */}
            <ExpandableCard
              title={t('profile.editSections.craft')}
              summary={t('profile.editSections.craftSummary', {
                cats: form.categories.length,
                skills: form.skills.length,
              })}
            >
              <Stack gap={5}>
                <Stack gap={2}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    <Text variant="label" tone="secondary">
                      {t('wizard.craft.categoriesLabel')}
                    </Text>
                    <Text variant="caption" tone="tertiary">
                      {t('wizard.categories.limit', { max: CATEGORIES_MAX })}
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
                  <View style={styles.chipWrap}>
                    {TalentSkillVocabulary.map((s) => (
                      <Chip
                        key={s}
                        label={s.replace(/_/g, ' ')}
                        selected={form.skills.includes(s)}
                        size="sm"
                        onPress={() => toggleSkill(s)}
                      />
                    ))}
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

            {/* VOICE — one row per dialect the talent has claimed; lets
                them record/replace a sample. Existing samples render via
                VoiceSamplePlayer. */}
            <ExpandableCard
              title={t('profile.editSections.voice')}
              summary={
                form.voiceSamples.length === 0
                  ? t('profile.editSections.voiceEmpty')
                  : t('profile.editSections.voiceCount', { count: form.voiceSamples.length })
              }
            >
              <Stack gap={3}>
                {form.dialects.length === 0 ? (
                  <Text variant="caption" tone="tertiary">
                    {t('profile.editSections.voiceNoDialects')}
                  </Text>
                ) : (
                  form.dialects.map((d) => {
                    const existing = form.voiceSamples.find((s) => s.dialect === d);
                    return (
                      <View key={d}>
                        <VoiceSampleRecorder
                          dialect={d}
                          label={t(`wizard.skills.dialects.${d}`)}
                          onUploaded={(url, durationMs) =>
                            setForm((p) =>
                              p
                                ? {
                                    ...p,
                                    voiceSamples: [
                                      { dialect: d, url, durationMs: durationMs ?? null },
                                      ...p.voiceSamples.filter((s) => s.dialect !== d),
                                    ],
                                  }
                                : p,
                            )
                          }
                          onError={(message) => toast.showError(message)}
                        />
                        {existing ? (
                          <View style={{ marginTop: space[1] }}>
                            <VoiceSamplePlayer
                              url={existing.url}
                              label={t('voice.recorder.preview')}
                              durationMs={existing.durationMs}
                            />
                          </View>
                        ) : null}
                      </View>
                    );
                  })
                )}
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
    </GlassBackdrop>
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
}: {
  title: string;
  summary: string;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  // Surface uses variant="solid" because this card renders inside the form's
  // ScrollView. Live BlurView re-renders on every scroll frame on iOS, so a
  // glass surface inside scrolling content kills FPS. The Liquid Glass
  // aesthetic still reads from the GlassBackdrop and GlassBar that sit
  // BEHIND the scroll surface — those don't re-render on scroll.
  return (
    <Surface padding={4} radiusKey="lg" variant="solid">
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
