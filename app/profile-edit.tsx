import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';

import { Button, Chip, Input, OptionRow, Stack, Surface, Text } from '@/src/design/components';
import { useTheme } from '@/src/design/theme';
import { radius, space, typography } from '@/src/design/tokens';
import { ApiError } from '@/src/lib/api';
import { getOwnTalentProfile, updateTalentProfile } from '@/src/lib/talent-client';
import type { TalentPublicView } from '@/src/shared/dto/talent';
import { UpdateTalentProfileInput } from '@/src/shared/dto/talent';
import { TalentCategoryValues, type TalentCategory } from '@/src/shared/enums';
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
}

function fromProfile(p: TalentPublicView): FormState {
  return {
    displayName: p.displayName,
    bio: p.bio ?? '',
    heightCm: p.heightCm !== null ? String(p.heightCm) : '',
    openToTravel: false,
    categories: [...p.categories],
    skills: [...p.skills],
  };
}

export default function ProfileEditScreen() {
  const { t, i18n } = useTranslation();
  const lang: 'en' | 'ar' = i18n.language === 'en' ? 'en' : 'ar';
  const theme = useTheme(lang);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState | null>(null);

  const load = useCallback(async () => {
    try {
      const profile = await getOwnTalentProfile();
      setForm(fromProfile(profile));
      setLoadError(null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/auth/phone');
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
    };
    return UpdateTalentProfileInput.safeParse(raw);
  }, [form]);

  const onSave = async () => {
    if (!patch) return;
    if (!patch.success) {
      setSaveError(t('profile.errors.validation'));
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await updateTalentProfile(patch.data);
      router.back();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace('/auth/phone');
        return;
      }
      setSaveError(err instanceof ApiError ? err.message : t('profile.errors.save'));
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
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={theme.accent} />
      </SafeAreaView>
    );
  }

  if (loadError || !form) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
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
      </SafeAreaView>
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
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.bg }}>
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
        <Pressable onPress={() => router.back()} hitSlop={12}>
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
          contentContainerStyle={{
            paddingHorizontal: space[5],
            paddingBottom: space[16],
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Stack gap={6}>
            <Input
              label={t('wizard.basics.displayName')}
              value={form.displayName}
              onChangeText={(v) => setForm((p) => (p ? { ...p, displayName: v } : p))}
              placeholder={t('wizard.basics.displayNamePlaceholder')}
              autoCapitalize="words"
              returnKeyType="next"
            />

            <Stack gap={2}>
              <Text variant="label" tone="secondary">
                {t('wizard.bio.title')}
              </Text>
              <Surface padding={4} radiusKey="md">
                <TextInput
                  value={form.bio}
                  onChangeText={(v) => setForm((p) => (p ? { ...p, bio: v.slice(0, BIO_MAX) } : p))}
                  placeholder={t('wizard.bio.placeholder')}
                  placeholderTextColor={theme.text.tertiary}
                  multiline
                  textAlignVertical="top"
                  style={{
                    minHeight: 120,
                    color: theme.text.primary,
                    fontSize: typography.scale.body.size,
                    lineHeight: typography.scale.body.lineHeight,
                  }}
                />
              </Surface>
              <Text variant="caption" tone="tertiary" align="right">
                {t('wizard.bio.counter', { current: form.bio.length, max: BIO_MAX })}
              </Text>
            </Stack>

            <Input
              label={t('wizard.skills.height')}
              value={form.heightCm}
              onChangeText={(v) => setForm((p) => (p ? { ...p, heightCm: v.replace(/[^0-9]/g, '') } : p))}
              placeholder={t('wizard.skills.heightPlaceholder')}
              keyboardType="number-pad"
              maxLength={3}
              error={heightInvalid ? t('wizard.errors.height') : undefined}
            />

            <OptionRow
              title={t('wizard.location.travel')}
              selected={form.openToTravel}
              onPress={() => setForm((p) => (p ? { ...p, openToTravel: !p.openToTravel } : p))}
            />

            <Stack gap={3}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text variant="label" tone="secondary">
                  {t('wizard.categories.title')}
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

            <Stack gap={3}>
              <Text variant="label" tone="secondary">
                {t('wizard.skills.skillsLabel')}
              </Text>
              <View style={styles.chipWrap}>
                {TalentSkillVocabulary.map((s) => (
                  <Chip
                    key={s}
                    label={s}
                    selected={form.skills.includes(s)}
                    size="sm"
                    onPress={() => toggleSkill(s)}
                  />
                ))}
              </View>
            </Stack>

            {saveError ? (
              <Text variant="caption" tone="danger" align="center">
                {saveError}
              </Text>
            ) : null}

            <Button
              label={t('profile.save')}
              variant="primary"
              size="lg"
              fullWidth
              loading={saving}
              disabled={!canSave}
              onPress={onSave}
            />
          </Stack>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
});
